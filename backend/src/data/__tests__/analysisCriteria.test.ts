import {
  getAllCriteria,
  getCriterionByCode,
  getCriteriaByCategory,
  getCategories,
} from '../analysisCriteria';

describe('Analysis Criteria Data', () => {
  describe('getAllCriteria', () => {
    it('should return an array of criteria', () => {
      const criteria = getAllCriteria();
      expect(Array.isArray(criteria)).toBe(true);
      expect(criteria.length).toBeGreaterThan(0);
    });
  });

  describe('getCriterionByCode', () => {
    it('should return a criterion when valid code is provided', () => {
      const criterion = getCriterionByCode('IP_PROPRIETE_CODE');
      expect(criterion).toBeDefined();
      expect(criterion?.code).toBe('IP_PROPRIETE_CODE');
      expect(criterion?.label).toBeTruthy();
    });

    it('should return undefined when invalid code is provided', () => {
      const criterion = getCriterionByCode('INVALID_CODE');
      expect(criterion).toBeUndefined();
    });
  });

  describe('getCriteriaByCategory', () => {
    it('should return criteria for valid category', () => {
      const criteria = getCriteriaByCategory('Propriété intellectuelle');
      expect(Array.isArray(criteria)).toBe(true);
      expect(criteria.length).toBeGreaterThan(0);
      criteria.forEach(c => {
        expect(c.category).toBe('Propriété intellectuelle');
      });
    });

    it('should return empty array for invalid category', () => {
      const criteria = getCriteriaByCategory('Invalid Category');
      expect(Array.isArray(criteria)).toBe(true);
      expect(criteria.length).toBe(0);
    });
  });

  describe('getCategories', () => {
    it('should return all unique categories', () => {
      const categories = getCategories();
      expect(Array.isArray(categories)).toBe(true);
      expect(categories.length).toBe(7);
      
      // Vérifier que les catégories attendues sont présentes
      expect(categories).toContain('Propriété intellectuelle');
      expect(categories).toContain('Responsabilité et garanties');
      expect(categories).toContain('Confidentialité et protection des données');
    });

    it('should not have duplicate categories', () => {
      const categories = getCategories();
      const uniqueCategories = new Set(categories);
      expect(categories.length).toBe(uniqueCategories.size);
    });
  });
});

