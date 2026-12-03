import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Dark theme
        surface: {
          base: '#0B0F14',
          raised: '#111827',
          border: '#1F2937',
        },
        accent: {
          gain: '#10B981',
          loss: '#EF4444',
          new: '#F59E0B',
        },
        text: {
          primary: '#F3F4F6',
          secondary: '#D1D5DB',
          muted: '#9CA3AF',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        xs: ['12px', { lineHeight: '1.4' }],
        sm: ['13px', { lineHeight: '1.5' }],
        base: ['14px', { lineHeight: '1.5' }],
        lg: ['15px', { lineHeight: '1.6' }],
        xl: ['16px', { lineHeight: '1.6' }],
        '2xl': ['18px', { lineHeight: '1.7' }],
      },
      letterSpacing: {
        wide: '0.1em',
      },
      spacing: {
        '44': '11rem',
        '52': '13rem',
      },
      maxWidth: {
        '7xl': '80rem',
      },
    },
  },
  plugins: [],
};

export default config;
