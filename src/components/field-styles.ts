// Borderless input with an underline that turns the tools color on focus
export const underlineInputClass =
    'h-auto rounded-none border-0 border-b-2 bg-transparent px-0 py-1 shadow-none focus-visible:border-cat-tools focus-visible:ring-0 dark:bg-transparent'

export const numberInputClass = `${underlineInputClass} text-right font-heading text-xl font-semibold`

// A choice in a ToggleGroup: outlined, gold when selected. For one that's filled by a picture, which the
// corner brackets below would cover
export const plainChoiceItemClass =
    'h-10 border text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary'

export const choiceItemClass = `corner-brackets ${plainChoiceItemClass}`

// For a choice that a second click turns off: hovering it while it's on softens its gold, a hint that
// clicking does that. Not for radio-style choices, which stay on
export const turnsOffClass =
    'data-[state=on]:hover:border-primary/60 data-[state=on]:hover:bg-primary/5'
// The same for a button that's on by aria-pressed. An outline button has its own hover fill in dark mode,
// so this needs a dark one too
export const pressedTurnsOffClass =
    'aria-pressed:hover:border-primary/60 aria-pressed:hover:bg-primary/5 dark:aria-pressed:hover:bg-primary/5'

// Controls that don't apply right now: faded and striped, with a "not allowed" cursor and no hover
// effects. They use aria-disabled rather than disabled, so they still receive the mouse, for the
// cursor (and tooltips later). One that's still selected (Cover's None in tech) keeps its gold look.
// The fade lifts during keyboard focus, since it would fade the focus outline too
export const lockedClass =
    'cursor-not-allowed bg-[repeating-linear-gradient(135deg,var(--muted)_0_5px,transparent_5px_10px)] opacity-35 [--brackets-hover-opacity:0] hover:text-muted-foreground focus-visible:opacity-100 data-[state=on]:bg-none data-[state=on]:opacity-100 data-[state=on]:hover:text-primary'

// Makes an aria-disabled button look and act like a disabled one. Use aria-disabled (with a guard
// in the click handler) for buttons that become unavailable while focused, like a stepper reaching
// its limit: a disabled button drops focus, while an aria-disabled one keeps it, and screen readers
// still say it's unavailable
export const ariaDisabledClass =
    'aria-disabled:pointer-events-none aria-disabled:opacity-50'

// The locked look for a button rather than a choice: an outline button also fills in on hover,
// which a locked one shouldn't. It takes both hover classes, since dark mode has its own hover fill
export const lockedButtonClass = `${lockedClass} hover:bg-transparent dark:hover:bg-transparent`
