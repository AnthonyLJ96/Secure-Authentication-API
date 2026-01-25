/**
 * Time utility functions for parsing and converting time strings
 */

/**
 * Converts a time string to milliseconds
 * Supports formats: '30s', '15m', '2h', '7d'
 * @param timeString - Time string to parse (e.g., '7d', '24h', '30m', '1800s')
 * @returns Time in milliseconds, defaults to 7 days for invalid inputs
 */
export function parseTimeStringToMs(timeString: string): number {
  // Safe parsing without regex - parse strings like '7d', '24h', '30m', '1800s'
  const cleanTimeString = timeString.trim().toLowerCase();

  if (!cleanTimeString || cleanTimeString.length < 2) {
    // Default to 7 days if invalid
    return 7 * 24 * 60 * 60 * 1000;
  }

  // Get the unit (last character)
  const unit = cleanTimeString.charAt(cleanTimeString.length - 1);
  const valueStr = cleanTimeString.slice(0, -1);

  // Parse the numeric value
  const value = parseInt(valueStr, 10);

  if (isNaN(value) || value <= 0) {
    // Default to 7 days if invalid number
    return 7 * 24 * 60 * 60 * 1000;
  }

  // Convert to milliseconds based on unit
  switch (unit) {
    case 's': // seconds
      return value * 1000;
    case 'm': // minutes
      return value * 60 * 1000;
    case 'h': // hours
      return value * 60 * 60 * 1000;
    case 'd': // days
      return value * 24 * 60 * 60 * 1000;
    default:
      // Default to 7 days if unknown unit
      return 7 * 24 * 60 * 60 * 1000;
  }
}

/**
 * @param ms - Milliseconds to convert
 * @returns time string (e.g., '7d', '24h', '30m')
 */
export function msToTimeString(ms: number): string {
  const days = Math.floor(ms / (24 * 60 * 60 * 1000));
  if (days > 0) return `${days}d`;

  const hours = Math.floor(ms / (60 * 60 * 1000));
  if (hours > 0) return `${hours}h`;

  const minutes = Math.floor(ms / (60 * 1000));
  if (minutes > 0) return `${minutes}m`;

  const seconds = Math.floor(ms / 1000);
  return `${seconds}s`;
}

/**
 * Converts a time string to seconds (for JWT expiresIn)
 * Supports formats: '30s', '15m', '2h', '7d'
 * @param timeString - Time string to parse (e.g., '7d', '24h', '30m', '1800s')
 * @returns Time in seconds, defaults to 7 days for invalid inputs
 */
export function parseTimeStringToSeconds(timeString: string): number {
  const cleanTimeString = timeString.trim().toLowerCase();

  if (!cleanTimeString || cleanTimeString.length < 2) {
    return 7 * 24 * 60 * 60; // 7 days in seconds
  }

  const unit = cleanTimeString.charAt(cleanTimeString.length - 1);
  const valueStr = cleanTimeString.slice(0, -1);
  const value = parseInt(valueStr, 10);

  if (isNaN(value) || value <= 0) {
    return 7 * 24 * 60 * 60; // 7 days in seconds
  }

  switch (unit) {
    case 's': // seconds
      return value;
    case 'm': // minutes
      return value * 60;
    case 'h': // hours
      return value * 60 * 60;
    case 'd': // days
      return value * 24 * 60 * 60;
    default:
      return 7 * 24 * 60 * 60; // 7 days in seconds
  }
}

/**
 * Time constants for common durations in milliseconds
 */
export const TIME_CONSTANTS = {
  SECOND: 1000,
  MINUTE: 60 * 1000,
  HOUR: 60 * 60 * 1000,
  DAY: 24 * 60 * 60 * 1000,
  WEEK: 7 * 24 * 60 * 60 * 1000,
} as const;
