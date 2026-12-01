
/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                primary: 'rgb(var(--color-primary) / <alpha-value>)',
                secondary: 'var(--text-strong)',
                gold: 'var(--color-warning)',
                gray: {
                    50: 'var(--surface-subtle)', 100: 'var(--surface-muted)', 200: 'var(--line)', 300: 'var(--line-strong)',
                    400: 'var(--text-muted)', 500: 'var(--text-muted)', 600: 'var(--text-body)', 700: 'var(--text-subheading)',
                    800: 'var(--text-dark)', 900: 'var(--text-strong)',
                },
            },
            fontFamily: {
                sans: ['var(--font-sans)'],
                mono: ['var(--font-sans)'],
            },
        },
    },
    plugins: [],
}
