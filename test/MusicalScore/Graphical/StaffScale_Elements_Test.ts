import { expect, vi } from "vitest";
import Vex from "vexflow";
import { StaffScaleFixture } from "../../Util/StaffScaleFixture";

// Measure ink in SVG, without pinning layout coordinates or exact glyph geometry.
describe("Staff scale: element sizes", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();
    const cases: string[][] = [
        ["pedal marks", "OSMD_Function_Test_Pedals.musicxml", "PedalMarking", "path", "height"],
        ["hairpins", "test_soft-accent_cresc_decresc_single_note.musicxml", "", ".osmd-wedge", "height"],
        ["ties", "test_tie_direction_simple.musicxml", "StaveTie", "path", "height"],
        ["grace notes", "OSMD_function_test_GraceNotes.xml", "GraceNote", ".vf-notehead", "width"],
        ["words", "test_words_dynamic_same_time_one_line.musicxml", "", "text", "height", "leggero e"],
        ["clef changes", "OSMD_function_test_in-measure-clefs.xml", "ClefNote", "path", "height"],
        ["fingerings", "test_fingering_Simple_Chords_Treble_Bass.musicxml", "", "text", "height", "1"],
        ["accents", "test_slur_overlap_articulation_accent.musicxml", "Articulation", "path", "height"],
        ["tremolo", "test_tremolo_single_note_triple_accidentals.musicxml", "Tremolo", "path", "width"],
        ["octave shift", "test_octave-shift_simple_piano.musicxml", "TextBracket", "path", "height"],
        ["octave-shift text", "test_octave-shift_simple_piano.musicxml", "TextBracket", "text", "height"],
        ["slurs", "test_Braille_SlursSimple.musicxml", "", ".osmd-slur", "height"],
        ["wavy lines", "test_wavy_line_trill_grace_notes.musicxml", "VibratoBracket", "path", "height"],
        ["chord symbols", "test_chord_symbol_centering_short_symbols.musicxml", "", ".osmd-chord-symbol", "height"],
        ["tuplets", "test_triplet_dotted_whole_note_duration.musicxml", "Tuplet", "path", "height"],
    ];

    it.each(cases)("scales %s roughly by half", async (kind, sample, type, selector, dimension, text) => {
        if (type) {
            const prototype: any = (Vex.Flow as any)[type].prototype;
            const draw: any = prototype.draw;
            vi.spyOn(prototype, "draw").mockImplementation(function(this: any, ...args: any[]): any {
                const context: any = this.context;
                context.openGroup("scale-test");
                try {
                    return draw.apply(this, args);
                } finally {
                    context.closeGroup();
                }
            });
            selector = `.vf-scale-test ${selector}`;
        }
        const size: () => number = () => {
            const nodes: SVGGraphicsElement[] = Array.from(fixture.container.querySelectorAll(selector));
            const element: SVGGraphicsElement = text ? nodes.find(node => node.textContent === text) :
                nodes.find(node => node.getBBox()[dimension as "height" | "width"] > 0);
            expect(element, `${kind} must draw ink`).not.to.equal(undefined);
            return element.getBBox()[dimension as "height" | "width"];
        };
        await fixture.loadScaled(sample, [1]);
        const full: number = size();
        expect(full).to.be.greaterThan(0);
        fixture.rescale([0.5]);
        const ratio: number = size() / full;
        // Ties retain their line thickness, so their ink height shrinks less.
        expect(ratio).to.be.within(0.4, kind === "ties" ? 0.7 : 0.65);
    });
});
