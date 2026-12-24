import type { ComponentType } from 'react'
import { IconMoon, IconSun } from '@tabler/icons-react'
import { useTheme } from './use-theme'

type ModeSwitch = {
    label: string
    icon: ComponentType
    switchMode: () => void
}

/** Switches between light and dark mode. The label and icon are for the mode it switches to */
export function useModeSwitch(): ModeSwitch {
    const { theme, setTheme } = useTheme()

    const isDark =
        theme === 'dark' ||
        (theme === 'system' &&
            window.matchMedia('(prefers-color-scheme: dark)').matches)

    return {
        label: isDark ? 'Light Mode' : 'Dark Mode',
        icon: isDark ? IconSun : IconMoon,
        switchMode: () => setTheme(isDark ? 'light' : 'dark'),
    }
}
