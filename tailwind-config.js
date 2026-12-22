tailwind.config = {
    theme: {
        extend: {
            colors: {
                'brand-primary': '#111827',    // A dark gray, almost black
                'brand-secondary': '#1F2937',  // A slightly lighter dark gray
                'brand-accent': '#ff9900',       // The orange accent
            },
            fontFamily: {
                sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
            },
            keyframes: {
                fadeInUp: {
                    '0%': { opacity: '0', transform: 'translateY(20px) scale(0.95)' },
                    '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
                },
                slideInUp: {
                    '0%': { transform: 'translateY(100%)' },
                    '100%': { transform: 'translateY(0)' },
                },
                shimmer: {
                    '0%': { backgroundPosition: '-200% 0' },
                    '100%': { backgroundPosition: '200% 0' },
                }
            },
            animation: {
                'fade-in-up': 'fadeInUp 0.3s ease-out forwards',
                'slide-in-up': 'slideInUp 0.3s ease-out forwards',
                'shimmer': 'shimmer 3s infinite linear',
                'pulse-slow': 'pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
            },
        }
    }
}
