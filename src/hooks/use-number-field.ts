import { useState, type ChangeEvent } from 'react'

type NumberFieldOptions = {
    max: number
    min?: number // anything lower becomes this once typing ends
    initial?: number
    decimal?: boolean // allow one decimal point, like 6.5
}

export type NumberField = {
    number: number
    setNumber: (next: number) => void
    // Spread onto the <input>
    inputProps: {
        value: string
        onFocus: () => void
        onChange: (event: ChangeEvent<HTMLInputElement>) => void
        onBlur: () => void
    }
}

// A number input that can be emptied while editing and restores its previous value if left empty
export function useNumberField({
    max,
    min = 0,
    initial = 0,
    decimal = false,
}: NumberFieldOptions): NumberField {
    const [text, setText] = useState(String(initial))
    const [previous, setPrevious] = useState(String(initial)) // the value when editing started

    // Empty → keep using the previous value
    const number = Math.max(min, Number(text === '' ? previous : text))

    function setNumber(next: number): void {
        setText(String(Math.min(max, Math.max(min, next))))
    }

    function clean(raw: string): string {
        if (!decimal) return raw.replace(/\D/g, '')
        // Keep digits and only the first decimal point
        const [whole, ...rest] = raw.replace(/[^\d.]/g, '').split('.')
        return rest.length > 0 ? `${whole}.${rest.join('')}` : whole
    }

    const inputProps = {
        value: text,
        onFocus: () => setPrevious(text), // remember the value as editing starts
        onChange: (event: ChangeEvent<HTMLInputElement>) => {
            const cleaned = clean(event.target.value)
            if (cleaned === '') {
                setText('')
            } else if (Number(cleaned) > max) {
                setText(String(max))
            } else {
                // Whole numbers drop leading zeros ("007" → "7"); decimals are left
                // alone mid-typing so "6." doesn't snap back to "6"
                setText(decimal ? cleaned : String(Number(cleaned)))
            }
        },
        onBlur: () => {
            // Left empty, or just "." → put the old value back
            if (text === '' || Number.isNaN(Number(text))) setText(previous)
            else if (Number(text) < min) setText(String(min))
        },
    }

    return { number, setNumber, inputProps }
}
