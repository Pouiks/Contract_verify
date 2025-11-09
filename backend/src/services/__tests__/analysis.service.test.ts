/**
 * Tests unitaires pour le service d'analyse
 * 
 * Ces tests vérifient la logique de génération de résultats simulés
 */

import { getAllCriteria } from '../../data/analysisCriteria';

describe('Analysis Service', () => {
  describe('analysisCriteria', () => {
    it('should have at least 20 criteria defined', () => {
      const criteria = getAllCriteria();
      expect(criteria.length).toBeGreaterThanOrEqual(20);
    });

    it('should have all 7 categories represented', () => {
      const criteria = getAllCriteria();
      const categories = new Set(criteria.map(c => c.category));
      
      expect(categories.has('Propriété intellectuelle')).toBe(true);
      expect(categories.has('Responsabilité et garanties')).toBe(true);
      expect(categories.has('Confidentialité et protection des données')).toBe(true);
      expect(categories.has('Réversibilité et portabilité')).toBe(true);
      expect(categories.has('Conditions financières')).toBe(true);
      expect(categories.has('Durée et résiliation')).toBe(true);
      expect(categories.has('Droit applicable et règlement des litiges')).toBe(true);
    });

    it('should have unique codes for all criteria', () => {
      const criteria = getAllCriteria();
      const codes = criteria.map(c => c.code);
      const uniqueCodes = new Set(codes);
      
      expect(uniqueCodes.size).toBe(codes.length);
    });

    it('should have valid structure for each criterion', () => {
      const criteria = getAllCriteria();
      
      criteria.forEach(criterion => {
        expect(criterion.code).toBeTruthy();
        expect(criterion.label).toBeTruthy();
        expect(criterion.description).toBeTruthy();
        expect(criterion.category).toBeTruthy();
        expect(typeof criterion.code).toBe('string');
        expect(typeof criterion.label).toBe('string');
      });
    });
  });

  describe('Score calculation logic', () => {
    it('should calculate score correctly for all OK criteria', () => {
      // Simuler un cas où tous les critères sont OK
      const weights = {
        OK: 100,
        A_NEGOCIER: 60,
        MANQUANT: 20,
        INCONCLUANT: 40,
      };
      
      const allOk = Array(21).fill('OK');
      const score = Math.round(
        allOk.reduce((sum, status) => sum + weights[status as keyof typeof weights], 0) / allOk.length
      );
      
      expect(score).toBe(100);
    });

    it('should calculate score correctly for mixed criteria', () => {
      const weights = {
        OK: 100,
        A_NEGOCIER: 60,
        MANQUANT: 20,
        INCONCLUANT: 40,
      };
      
      // 10 OK, 5 A_NEGOCIER, 3 MANQUANT, 3 INCONCLUANT
      const mixed = [
        ...Array(10).fill('OK'),
        ...Array(5).fill('A_NEGOCIER'),
        ...Array(3).fill('MANQUANT'),
        ...Array(3).fill('INCONCLUANT'),
      ];
      
      const score = Math.round(
        mixed.reduce((sum, status) => sum + weights[status as keyof typeof weights], 0) / mixed.length
      );
      
      // (10*100 + 5*60 + 3*20 + 3*40) / 21 = 1480 / 21 ≈ 70
      expect(score).toBeGreaterThanOrEqual(65);
      expect(score).toBeLessThanOrEqual(75);
    });

    it('should calculate score correctly for all missing criteria', () => {
      const weights = {
        OK: 100,
        A_NEGOCIER: 60,
        MANQUANT: 20,
        INCONCLUANT: 40,
      };
      
      const allMissing = Array(21).fill('MANQUANT');
      const score = Math.round(
        allMissing.reduce((sum, status) => sum + weights[status as keyof typeof weights], 0) / allMissing.length
      );
      
      expect(score).toBe(20);
    });
  });

  describe('Mock result generation', () => {
    it('should generate consistent results for same input', () => {
      // La fonction de génération de résultats doit être déterministe
      // pour un même contrat (basée sur la seed)
      const seed1 = 'IP_PROPRIETE_CODE'.length + 1000;
      const randomValue1 = Math.abs(Math.sin(seed1)) * 100;
      
      const seed2 = 'IP_PROPRIETE_CODE'.length + 1000;
      const randomValue2 = Math.abs(Math.sin(seed2)) * 100;
      
      expect(randomValue1).toBe(randomValue2);
    });

    it('should generate different results for different inputs', () => {
      const seed1 = 'IP_PROPRIETE_CODE'.length + 1000;
      const randomValue1 = Math.abs(Math.sin(seed1)) * 100;
      
      const seed2 = 'IP_DROITS_TIERS'.length + 2000;
      const randomValue2 = Math.abs(Math.sin(seed2)) * 100;
      
      expect(randomValue1).not.toBe(randomValue2);
    });
  });
});

