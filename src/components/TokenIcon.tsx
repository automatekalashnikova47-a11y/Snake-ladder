import React from 'react';
import { TokenShape } from '../types/game';

interface TokenIconProps {
  shape: TokenShape;
  fill: string;
  rim: string;
  size?: number;
  className?: string;
}

export const TokenIcon: React.FC<TokenIconProps> = ({
  shape,
  fill,
  rim,
  size = 28,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle drop shadow */}
      <circle cx="20" cy="22" r="15.5" fill="rgba(12, 8, 5, 0.45)" />
      {/* Outer brass/enamel rim */}
      <circle cx="20" cy="20" r="15.5" fill={rim} />
      {/* Inner enamel body */}
      <circle cx="20" cy="20" r="12.8" fill={fill} />
      {/* Specular top highlight */}
      <path
        d="M11.5 14.5C13.8 10.6 18.8 9.2 23.2 10.4"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />

      {/* Distinct inner glyph per player shape for color-blind clarity */}
      {shape === 'crown' && (
        <path
          d="M13 24.5L11.8 16.5L16.3 19.5L20 14L23.7 19.5L28.2 16.5L27 24.5H13Z"
          fill="#FFFFFF"
          stroke="rgba(0,0,0,0.22)"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      )}
      {shape === 'compass' && (
        <g>
          <path
            d="M20 11.5L22.8 17.2L28.5 20L22.8 22.8L20 28.5L17.2 22.8L11.5 20L17.2 17.2L20 11.5Z"
            fill="#FFFFFF"
          />
          <circle cx="20" cy="20" r="2.2" fill={fill} />
        </g>
      )}
      {shape === 'owl' && (
        <g>
          <path
            d="M14 15.5C14 14 15.8 13 17.5 14L20 15.6L22.5 14C24.2 13 26 14 26 15.5V22.5C26 25.2 23.3 27 20 27C16.7 27 14 25.2 14 22.5V15.5Z"
            fill="#FFFFFF"
          />
          <circle cx="17.3" cy="18.8" r="1.4" fill={fill} />
          <circle cx="22.7" cy="18.8" r="1.4" fill={fill} />
          <path d="M19.1 21L20 22.7L20.9 21H19.1Z" fill={fill} />
        </g>
      )}
      {shape === 'stag' && (
        <path
          d="M20 12L26.5 20L20 28L13.5 20L20 12Z"
          fill="#FFFFFF"
          stroke="rgba(0,0,0,0.2)"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};
