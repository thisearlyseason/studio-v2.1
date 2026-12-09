export const fadeDirections = {
  right: 'Left to right', left: 'Right to left', bottom: 'Top to bottom', top: 'Bottom to top',
  'bottom right': 'Top left to bottom right', 'bottom left': 'Top right to bottom left',
  'top right': 'Bottom left to top right', 'top left': 'Bottom right to top left',
} as const;
type FadeDirection = keyof typeof fadeDirections;
export type CoverGradient = { color: string; endColor?: string; direction?: FadeDirection; transparency: number };
export const defaultCoverGradient: CoverGradient = { color: '#041123', transparency: 0 };

export function readCoverGradient(value: unknown): CoverGradient {
  if (!value || typeof value !== 'object' || !('color' in value) ||
      typeof value.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.color) ||
      !('transparency' in value) || typeof value.transparency !== 'number' ||
      !Number.isInteger(value.transparency) || value.transparency < 0 || value.transparency > 100) {
    throw new Error('Choose a gradient color and transparency between 0 and 100%.');
  }
  const gradient: CoverGradient = { color: value.color.toLowerCase(), transparency: value.transparency };
  if ('endColor' in value) {
    if (typeof value.endColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.endColor)) throw new Error('Choose a valid end color.');
    gradient.endColor = value.endColor.toLowerCase();
  }
  if ('direction' in value) {
    if (typeof value.direction !== 'string' || !Object.prototype.hasOwnProperty.call(fadeDirections, value.direction)) throw new Error('Choose a valid fade direction.');
    gradient.direction = value.direction as FadeDirection;
  }
  return gradient;
}

export function gradientBackground({ color, endColor = color, direction = 'right', transparency }: CoverGradient) {
  const stop = (hex: string, strength: number) =>
    hex + Math.round(255 * strength * (1 - transparency / 100)).toString(16).padStart(2, '0');
  const stops = color === endColor
    ? [stop(color, 0.95), stop(color, 0.6), stop(color, 0.15)]
    : [stop(color, 0.95), stop(endColor, 0.15)];
  return 'linear-gradient(to ' + direction + ', ' + stops.join(', ') + ')';
}
