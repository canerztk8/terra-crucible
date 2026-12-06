import React from 'react';
import {
  CATEGORY_ICON_KEY,
  DEFAULT_ICON_KEY,
  ELEMENT_ICON_KEY,
  ICON_SVGS,
  TOOL_ICON_KEY,
} from '../data/elementIcons';

export function liftColorForDarkUi(hex: string): string {
  const clean = (hex || '#9aa3af').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '8').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return '#b8c2cf';

  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  // Perceived relative luminance (sRGB approx)
  const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (luma >= 0.28) {
    return `#${full}`;
  }
  // Lift very dark minerals/fuels/ash toward slate-silver while retaining hue tint
  const mix = (0.28 - luma) / 0.28;
  const blend = 0.35 + mix * 0.42;
  const nr = Math.round(r + (220 - r) * blend);
  const ng = Math.round(g + (228 - g) * blend);
  const nb = Math.round(b + (239 - b) * blend);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

interface ElementIconProps {
  iconKey: string;
  color?: string;
  size?: number;
  className?: string;
}

export const ElementIcon: React.FC<ElementIconProps> = ({
  iconKey,
  color = 'currentColor',
  size = 20,
  className,
}) => {
  const body = ICON_SVGS[iconKey] ?? ICON_SVGS[DEFAULT_ICON_KEY] ?? '';
  return (
    <svg
      viewBox="0 0 512 512"
      width={size}
      height={size}
      aria-hidden="true"
      className={className}
      style={{ color, display: 'block', flexShrink: 0 }}
      dangerouslySetInnerHTML={{ __html: body }}
    />
  );
};

export function getElementIconKey(elementKey: string, category?: string): string {
  return ELEMENT_ICON_KEY[elementKey] ?? CATEGORY_ICON_KEY[category ?? 'all'] ?? DEFAULT_ICON_KEY;
}

export function getCategoryIconKey(category: string): string {
  return CATEGORY_ICON_KEY[category] ?? DEFAULT_ICON_KEY;
}

export function getToolIconKey(tool: string): string {
  return TOOL_ICON_KEY[tool] ?? DEFAULT_ICON_KEY;
}
