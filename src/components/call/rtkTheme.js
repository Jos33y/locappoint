// RealtimeKit's own screens in our look, read from the live tokens so the colours have one home.
const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

export const rtkTheme = () => ({
    theme: 'darkest',
    borderRadius: 'extra-rounded',
    borderWidth: 'thin',
    spacingBase: 4,
    fontFamily: 'Inter',
    colors: {
        background: {
            1000: token('--lc-well'),
            900: token('--lc-canvas'),
            800: token('--lc-panel'),
            700: token('--lc-card'),
            600: token('--lc-raised'),
        },
        brand: {
            300: token('--azure-soft'),
            400: token('--lc-info'),
            500: token('--azure'),
            600: token('--lc-azure-button'),
            700: token('--lc-azure-hover'),
        },
        danger: token('--danger'),
        success: token('--success'),
        warning: token('--signal'),
        text: token('--lc-ink-1'),
        'text-on-brand': token('--lc-on-accent'),
        'video-bg': token('--lc-card'),
    },
})
