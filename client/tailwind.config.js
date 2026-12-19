/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          DEFAULT: '#123C32',
          hover: '#0E3129',
          soft: '#E6EFEA',
        },
        action: {
          DEFAULT: '#167D5A',
          hover: '#12674A',
          soft: '#E8F5ED',
        },
        ink: {
          DEFAULT: '#172B25',
          secondary: '#5A6B64',
          muted: '#6E7F78',
        },
        canvas: '#F6F8F5',
        surface: {
          DEFAULT: '#FFFFFF',
          subtle: '#F0F4F0',
        },
        line: {
          DEFAULT: '#E3E9E4',
          strong: '#CED8D0',
        },
        status: {
          successBg: '#E8F5ED',
          successText: '#145E41',
          successBorder: '#C4E4D0',
          warningBg: '#FFF4DE',
          warningText: '#8A5810',
          warningBorder: '#F2D699',
          errorBg: '#FDECEC',
          errorText: '#A93636',
          errorBorder: '#F4C5C5',
          infoBg: '#EEF4F2',
          infoText: '#2B4F45',
          infoBorder: '#D3E0DC',
        },
      },
      borderRadius: {
        card: '14px',
        control: '10px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(18, 60, 50, 0.04), 0 1px 1px rgba(18, 60, 50, 0.02)',
        elevated: '0 10px 30px -10px rgba(18, 60, 50, 0.14), 0 4px 10px -4px rgba(18, 60, 50, 0.06)',
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
