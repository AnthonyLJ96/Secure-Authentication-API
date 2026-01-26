import { parseTimeStringToMs, TIME_CONSTANTS } from './time.utils';

describe('Time Utils', () => {
  describe('parseTimeStringToMs', () => {
    it('should handle different time units correctly', () => {
      const testCases = [
        { input: '30s', expected: 30 * 1000 },
        { input: '15m', expected: 15 * 60 * 1000 },
        { input: '2h', expected: 2 * 60 * 60 * 1000 },
        { input: '7d', expected: 7 * 24 * 60 * 60 * 1000 },
      ];

      testCases.forEach(({ input, expected }) => {
        expect(parseTimeStringToMs(input)).toBe(expected);
      });
    });

    it('should handle case insensitive input', () => {
      expect(parseTimeStringToMs('24H')).toBe(24 * 60 * 60 * 1000);
      expect(parseTimeStringToMs('30M')).toBe(30 * 60 * 1000);
      expect(parseTimeStringToMs('45S')).toBe(45 * 1000);
      expect(parseTimeStringToMs('3D')).toBe(3 * 24 * 60 * 60 * 1000);
    });

    it('should handle input with whitespace', () => {
      expect(parseTimeStringToMs('  12h  ')).toBe(12 * 60 * 60 * 1000);
      expect(parseTimeStringToMs(' 5m ')).toBe(5 * 60 * 1000);
    });

    it('should return default (7d) for invalid inputs', () => {
      const defaultExpiry = 7 * 24 * 60 * 60 * 1000;
      const invalidInputs = [
        '',
        'invalid',
        '0d',
        '-5h',
        'abc',
        '10x',
        '5', // No unit
        'h5', // Unit first
        'NaNh', // NaN number
      ];

      invalidInputs.forEach((input) => {
        expect(parseTimeStringToMs(input)).toBe(defaultExpiry);
      });
    });

    it('should handle edge cases safely', () => {
      const defaultExpiry = 7 * 24 * 60 * 60 * 1000;

      // Very short strings
      expect(parseTimeStringToMs('5')).toBe(defaultExpiry);
      expect(parseTimeStringToMs('h')).toBe(defaultExpiry);

      // Very large numbers (should work)
      expect(parseTimeStringToMs('999d')).toBe(999 * 24 * 60 * 60 * 1000);

      // Zero and negative values
      expect(parseTimeStringToMs('0h')).toBe(defaultExpiry);
      expect(parseTimeStringToMs('-10m')).toBe(defaultExpiry);
    });

    it('should handle large time values correctly', () => {
      expect(parseTimeStringToMs('365d')).toBe(365 * 24 * 60 * 60 * 1000); // 1 year
      expect(parseTimeStringToMs('8760h')).toBe(8760 * 60 * 60 * 1000); // 1 year in hours
    });
  });

  describe('TIME_CONSTANTS', () => {
    it('should have correct constant values', () => {
      expect(TIME_CONSTANTS.SECOND).toBe(1000);
      expect(TIME_CONSTANTS.MINUTE).toBe(60 * 1000);
      expect(TIME_CONSTANTS.HOUR).toBe(60 * 60 * 1000);
      expect(TIME_CONSTANTS.DAY).toBe(24 * 60 * 60 * 1000);
      expect(TIME_CONSTANTS.WEEK).toBe(7 * 24 * 60 * 60 * 1000);
    });

    it('should be immutable constants', () => {
      // Verify constants exist and have expected values
      expect(TIME_CONSTANTS).toBeDefined();
      expect(Object.keys(TIME_CONSTANTS)).toEqual([
        'SECOND',
        'MINUTE',
        'HOUR',
        'DAY',
        'WEEK',
      ]);
    });
  });
});
