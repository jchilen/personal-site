import { describe, expect, test } from 'vitest'
import {
    isTrackpadPinch,
    mapKeyAction,
    pageKeyAction,
    wheelAction,
    type WheelInput,
} from './input-mapping'
import { NO_TURN, turnWheel } from './zoom-ladder'

const NOTCH: WheelInput = {
    deltaX: 0,
    deltaY: 100,
    deltaMode: 0,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
}
const NORMAL = { ctrlKeyHeld: false, swapZoom: false }
const SWAPPED = { ctrlKeyHeld: false, swapZoom: true }

describe('the wheel', () => {
    /** Every step the wheel makes from these deltas, 50 ms apart */
    function steps(events: Partial<WheelInput>[]): string[] {
        let turn = NO_TURN
        return events.flatMap((event, i) => {
            const action = wheelAction({ ...NOTCH, ...event }, NORMAL)
            if (action.type !== 'zoom') return [action.type]
            const result = turnWheel(turn, action.notches, i * 50)
            turn = result.turn
            return result.step ?? []
        })
    }
    const tenTimes = (event: Partial<WheelInput>) =>
        Array.from({ length: 10 }, () => event)

    test.each([100, 120, 125, 400 / 3, 150, 200, 1000])(
        'a notch of %f pixels is one step, every time',
        (deltaY) => {
            const out = Array.from({ length: 10 }, () => 'out')
            expect(steps(tenTimes({ deltaY }))).toEqual(out)
            expect(steps(tenTimes({ deltaY, wheelDeltaY: -120 }))).toEqual(out)
            expect(steps(tenTimes({ deltaY: -deltaY }))).toEqual(
                out.map(() => 'in'),
            )
        },
    )

    test('a large delta is a notch, even if the browser counts it as less', () => {
        expect(steps([{ deltaY: 150, wheelDeltaY: -60 }])).toEqual(['out'])
    })

    test('a notch in lines or pages is one step', () => {
        for (const deltaY of [1, 3, 8]) {
            expect(steps([{ deltaY, deltaMode: 1 }])).toEqual(['out'])
        }
        expect(steps([{ deltaY: -1, deltaMode: 2 }])).toEqual(['in'])
    })

    test('small deltas add up to a step', () => {
        expect(steps(tenTimes({ deltaY: 9 }))).toEqual([])
        expect(steps(tenTimes({ deltaY: 10 }))).toEqual(['out'])
        expect(steps(tenTimes({ deltaY: -25 }))).toEqual(['in', 'in'])
    })

    test('a small notch is still one step where the browser counts notches', () => {
        // Windows set to scroll 1 line at a time
        expect(steps([{ deltaY: 33, wheelDeltaY: -120 }])).toEqual(['out'])
        // Part of a notch, from a smooth wheel set to scroll 8 lines
        expect(steps([{ deltaY: 33, wheelDeltaY: -15 }])).toEqual([])
    })

    test.each(['ctrlKey', 'metaKey', 'altKey'])(
        'with %s, scrolls up and down',
        (key) => {
            const held = { ...NORMAL, ctrlKeyHeld: true }
            expect(wheelAction({ ...NOTCH, [key]: true }, held)).toEqual({
                type: 'pan',
                dx: 0,
                dy: -100,
            })
        },
    )

    test('with Shift, scrolls sideways, whichever way the system reports it', () => {
        const sideways = { type: 'pan', dx: -100, dy: 0 }
        expect(wheelAction({ ...NOTCH, shiftKey: true }, NORMAL)).toEqual(
            sideways,
        )
        expect(
            wheelAction(
                { ...NOTCH, shiftKey: true, deltaX: 100, deltaY: 0 },
                SWAPPED,
            ),
        ).toEqual(sideways)
    })

    test('a sideways trackpad swipe scrolls sideways, even if it isn’t level', () => {
        expect(
            wheelAction({ ...NOTCH, deltaX: -30, deltaY: 8 }, NORMAL),
        ).toEqual({
            type: 'pan',
            dx: 30,
            dy: 0,
        })
    })

    test('swapped: the plain wheel scrolls, and a modifier zooms', () => {
        expect(wheelAction(NOTCH, SWAPPED)).toEqual({
            type: 'pan',
            dx: 0,
            dy: -100,
        })
        for (const key of ['ctrlKey', 'metaKey', 'altKey']) {
            const held = { ...SWAPPED, ctrlKeyHeld: true }
            expect(wheelAction({ ...NOTCH, [key]: true }, held).type).toBe(
                'zoom',
            )
        }
    })

    test('counts lines as more than pixels', () => {
        const lines = { ...NOTCH, deltaY: 3, deltaMode: 1, altKey: true }
        expect(wheelAction(lines, NORMAL)).toEqual({
            type: 'pan',
            dx: 0,
            dy: -48,
        })
    })
})

describe('a trackpad pinch', () => {
    test('is Ctrl with no Ctrl key held', () => {
        expect(isTrackpadPinch({ ctrlKey: true }, false)).toBe(true)
        expect(isTrackpadPinch({ ctrlKey: true }, true)).toBe(false)
        expect(isTrackpadPinch({ ctrlKey: false }, false)).toBe(false)
    })

    test('always zooms, swapped or not', () => {
        const pinch = { ...NOTCH, deltaY: 4, ctrlKey: true }
        const zoom = { type: 'pinch', factor: expect.closeTo(0.961, 3) }
        expect(wheelAction(pinch, NORMAL)).toEqual(zoom)
        expect(wheelAction(pinch, SWAPPED)).toEqual(zoom)
    })

    test('can’t jump the whole zoom range in one event', () => {
        expect(
            wheelAction({ ...NOTCH, deltaY: 5000, ctrlKey: true }, NORMAL),
        ).toEqual({ type: 'pinch', factor: expect.closeTo(0.607, 3) })
    })
})

describe('keys on the map', () => {
    const press = { ctrlKey: false, metaKey: false, altKey: false }

    test('zoom, fit, and move the cursor', () => {
        const action = (key: string) => mapKeyAction({ ...press, key })
        expect(action('+')).toEqual({ type: 'zoomIn' })
        expect(action('=')).toEqual({ type: 'zoomIn' })
        expect(action('-')).toEqual({ type: 'zoomOut' })
        expect(action('0')).toEqual({ type: 'fit' })
        expect(action('ArrowUp')).toEqual({
            type: 'moveCursor',
            cols: 0,
            rows: -1,
        })
        expect(action('a')).toBeNull()
    })

    test('leave the browser’s own zoom alone', () => {
        for (const key of ['+', '-', '0']) {
            expect(mapKeyAction({ ...press, key, ctrlKey: true })).toBeNull()
            expect(mapKeyAction({ ...press, key, metaKey: true })).toBeNull()
        }
    })
})

describe('keys for the tools', () => {
    const NONE = { ctrlKey: false, metaKey: false, altKey: false }

    test('Enter, Delete and the menu keys work on the map', () => {
        const action = (key: string, shiftKey = false) =>
            mapKeyAction({ ...NONE, shiftKey, key })?.type
        expect(action('Enter')).toBe('act')
        expect(action('Enter', true)).toBe('act')
        expect(action('Delete')).toBe('delete')
        expect(action('Backspace')).toBe('delete')
        expect(action('ContextMenu')).toBe('menu')
        expect(action('F10', true)).toBe('menu')
        expect(action('F10')).toBeUndefined()
    })

    test('undo and redo work with Ctrl or Cmd', () => {
        const ctrl = { ...NONE, ctrlKey: true }
        const cmd = { ...NONE, metaKey: true }
        for (const held of [ctrl, cmd]) {
            expect(pageKeyAction({ ...held, key: 'z' })).toBe('undo')
            expect(pageKeyAction({ ...held, shiftKey: true, key: 'Z' })).toBe(
                'redo',
            )
        }
        expect(pageKeyAction({ ...ctrl, key: 'y' })).toBe('redo')
        // Cmd + Y opens the history in Mac browsers
        expect(pageKeyAction({ ...cmd, key: 'y' })).toBeNull()
        expect(pageKeyAction({ ...NONE, key: 'z' })).toBeNull()
    })

    test('brackets change the eraser size, with AltGr too', () => {
        const altGr = { ...NONE, ctrlKey: true, altKey: true }
        for (const held of [NONE, altGr]) {
            expect(pageKeyAction({ ...held, key: '[' })).toBe('smaller')
            expect(pageKeyAction({ ...held, key: ']' })).toBe('bigger')
        }
        // Cmd + [ goes back a page
        expect(pageKeyAction({ ...NONE, metaKey: true, key: '[' })).toBeNull()
        expect(pageKeyAction({ ...NONE, key: 'Escape' })).toBe('cancel')
    })
})
