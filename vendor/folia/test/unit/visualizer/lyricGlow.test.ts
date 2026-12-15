import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as pixi from 'pixi.js';
import type { Theme } from '@/types';
import { parseColorChannels, resolveGlowColorStrength } from '@/components/visualizer/colorMix';
import { buildSonnetTextView } from '@/components/visualizer/sonnet/sonnetTextViewBuilder';
import type { SonnetTypographyPlacement } from '@/components/visualizer/sonnet/sonnetTypographyLayout';

// Exercises real Pixi display trees; only canvas rasterization and GPU capability probing are stubbed.
const cleanups: (() => void)[] = [];
const theme: Theme = {
    name: 'glow', primaryColor: '#ffffff', accentColor: '#ffffff',
    secondaryColor: '#ffffff', backgroundColor: '#ffffff',
    fontStyle: 'sans', animationIntensity: 'normal',
};

beforeEach(() => {
    vi.spyOn(pixi.DOMAdapter.get(), 'createCanvas').mockReturnValue({
        getContext: () => null,
    } as unknown as HTMLCanvasElement);
});

afterEach(() => {
    cleanups.splice(0).forEach(destroy => destroy());
    vi.restoreAllMocks();
});

function sonnet(colors: Partial<Theme>, role: SonnetTypographyPlacement['role'] = 'hero', glowEnabled = true) {
    const root = new pixi.Container();
    const [guideLayer, haloLayer, textLayer] = Array.from({ length: 3 }, () => new pixi.Container());
    root.addChild(guideLayer, haloLayer, textLayer);
    cleanups.push(() => root.destroy({ children: true }));
    const view = buildSonnetTextView(pixi, {
        segment: {
            text: 'Glow', startOffset: 0, endOffset: 4, startTime: 0, endTime: 1,
            wordIndices: [0], isWordLike: true,
            graphemes: Array.from('Glow', (char, index) => ({ char, startTime: index / 4, endTime: (index + 1) / 4 })),
        },
        placement: {
            segmentIndex: 0, displayText: 'Glow', role, fontScale: 1,
            measuredWidth: 120, measuredHeight: 60, x: 100, y: 80,
            rotation: 0, enterX: 0, enterY: 60, vertical: false,
            layoutDirection: 'horizontal', timingPhase: 0.5,
        },
        segmentIndex: 0, baseFontSize: 60, shotStartTime: 0, shotEndTime: 4,
        paragraphKind: 'verse', width: 800, fontFamily: 'sans-serif',
        theme: { ...theme, ...colors }, glowEnabled, showFixedGeo: false,
        guideLayer, haloLayer, textLayer,
    });
    const text = view.glyphs.map(glyph => glyph.display.children.find(child => child instanceof pixi.Text) as pixi.Text);
    return { view, text };
}

describe('Sonnet lyric glow', () => {
    it('removes dark shadows without changing glyph fill, padding, positions or timing', () => {
        const dark = sonnet({ primaryColor: '#111111' });
        const bright = sonnet({});
        expect(dark.text).toHaveLength(4);
        for (const glyph of dark.text) {
            expect(glyph.style.dropShadow).toBeUndefined();
            expect(glyph.style.fill).toBe('#111111');
            expect(glyph.style.padding).toBe(bright.text[0].style.padding);
            expect(glyph.style.padding).toBeGreaterThan(0);
        }
        const layout = (value: ReturnType<typeof sonnet>) => value.view.glyphs.map(glyph => ({
            x: glyph.baseX, y: glyph.baseY, start: glyph.startTime, settle: glyph.settleTime,
        }));
        expect(layout(dark)).toEqual(layout(bright));
        expect(bright.text[0].style.dropShadow).toMatchObject({ color: '#ffffff', alpha: 0.8 });
    });

    it.each([
        ['hero', { primaryColor: '#ffffff', wordColors: [{ word: 'glow', color: '#111111' }] }, false],
        ['hero', { primaryColor: '#111111', wordColors: [{ word: 'glow', color: '#ffffff' }] }, true],
        ['support', { primaryColor: '#ffffff', accentColor: '#111111' }, false],
        ['support', { primaryColor: '#111111', accentColor: '#ffffff' }, true],
    ] as const)('uses the selected keyword or accent color for %s', (role, colors, glowing) => {
        const { text } = sonnet({ ...colors, wordColors: 'wordColors' in colors ? [...colors.wordColors] : undefined }, role);
        expect(Boolean(text[0].style.dropShadow)).toBe(glowing);
        if (glowing) expect(text[0].style.dropShadow?.alpha).toBe(0.8);
    });

    it('keeps the glow toggle and decoration roles shadow-free', () => {
        const disabled = sonnet({}, 'hero', false);
        const decoration = sonnet({}, 'decoration');
        expect(disabled.text[0].style.dropShadow).toBeUndefined();
        expect(decoration.text[0].style.dropShadow).toBeUndefined();
        expect(disabled.text[0].style.padding).toBe(0);
        expect(decoration.text[0].style.padding).toBe(0);
    });
});

describe('glow color strength', () => {
    it.each([[0, 0], [110, 0], [135, 0.5], [160, 1], [255, 1]])(
        'maps grayscale %s to strength %s', (channel, strength) => {
            expect(resolveGlowColorStrength(channel, channel, channel)).toBeCloseTo(strength);
        },
    );

    it.each([['#ef4444', 1], ['#2563eb', 1], ['#101828', 0], ['#111827', 0]])(
        'gates %s on its brightest channel, not luma', (hex, strength) => {
            const { r, g, b } = parseColorChannels(hex)!;
            expect(resolveGlowColorStrength(r, g, b)).toBeCloseTo(strength);
        },
    );
});
