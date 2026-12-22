import { GraphicalLyricEntry } from "../../../src/MusicalScore/Graphical/GraphicalLyricEntry";
import { GraphicalNote } from "../../../src/MusicalScore/Graphical/GraphicalNote";
import { StaffScaleFixture } from "../../Util/StaffScaleFixture";
import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { GraphicalMeasure } from "../../../src/MusicalScore/Graphical/GraphicalMeasure";
import { VexFlowVoiceEntry } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";
import { Staff } from "../../../src/MusicalScore/VoiceData/Staff";
import { VexFlowMeasure } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";

/** A part of sizedScore(): its <staff-size> and other attributes and its notes, by measure number. */
interface TestPart {
    sizes?: { [measure: number]: number };
    attributes?: { [measure: number]: string };
    notes: (measure: number) => string;
}

/** A score of one-staff parts in 4/4 with two divisions per quarter, a G clef and C major. */
function sizedScore(parts: TestPart[], measureCount: number): string {
    const partList: string = parts.map((part, index) => `<score-part id="P${index + 1}"><part-name>P${index + 1}</part-name></score-part>`).join("");
    const body: string = parts.map((part, index) => `<part id="P${index + 1}">` + Array.from({ length: measureCount }, (unused, measureIndex) => {
        const number: number = measureIndex + 1;
        const first: string = number === 1 ? "<divisions>2</divisions><key><fifths>0</fifths></key>" +
            "<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>" : "";
        const size: string = part.sizes?.[number] ? `<staff-details><staff-size>${part.sizes[number]}</staff-size></staff-details>` : "";
        const content: string = first + (part.attributes?.[number] ?? "") + size;
        return `<measure number="${number}">${content ? `<attributes>${content}</attributes>` : ""}${part.notes(number)}</measure>`;
    }).join("") + "</part>").join("");
    return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list>${partList}</part-list>${body}</score-partwise>`;
}

const restNotes: (measure: number, first?: number, last?: number) => string =
    (measure, first = 6, last = 11) => measure >= first && measure <= last ?
    "<note><rest measure=\"yes\"/><duration>8</duration></note>" : wholeNote;
const sixMeasureRest: { [measure: number]: string } = { 6: "<measure-style><multiple-rest>6</multiple-rest></measure-style>" };
const wholeNote: string = "<note><pitch><step>C</step><octave>5</octave></pitch><duration>8</duration><type>whole</type></note>";
const accentedEighths: string = ("<note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><type>eighth</type>" +
    "<notations><articulations><accent/></articulations></notations></note>").repeat(8);

describe("Staff size change mid-piece (Staff.StaffSizeXMLChanges, EngravingRules.StaffSizeFromXML)", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();
    let osmd: OpenSheetMusicDisplay;
    const sample: string = "test_staff_size_change_mid_piece.musicxml";

    beforeEach(() => {
        osmd = fixture.osmd;
    });

    function systemStartMeasures(): number[] {
        return fixture.systems().map(system => system.StaffLines[0].Measures[0].MeasureNumber);
    }

    function lowerScales(): number[] {
        return fixture.systems().map(system => system.StaffLines[1].Scale);
    }

    function drawnLowerMeasure(measureNumber: number): GraphicalMeasure {
        return fixture.systems().flatMap(system => system.StaffLines[1].Measures).find(measure => measure.MeasureNumber === measureNumber);
    }

    function glyphScale(measure: GraphicalMeasure): number {
        return ((measure.staffEntries[0].graphicalVoiceEntries[0] as VexFlowVoiceEntry).vfStaveNote as any).render_options.glyph_font_scale;
    }

    function expectConsistentMeasures(): void {
        for (const system of fixture.systems()) {
            for (const staffLine of system.StaffLines) {
                for (const measure of staffLine.Measures.filter(m => !m.IsExtraGraphicalMeasure)) {
                    expect(measure.getStaffScale(osmd.EngravingRules)).to.equal(staffLine.Scale);
                    expect(osmd.GraphicSheet.MeasureList[measure.parentSourceMeasure.measureListIndex]).to.include(measure);
                }
            }
        }
    }

    it("resets numbered lyrics in old-size measures before repeated width calculations", async () => {
        osmd.EngravingRules.NewSystemAtXMLNewSystemAttribute = true;
        osmd.EngravingRules.LyricsUseXPaddingForLongLyrics = false;
        const texts: string[] = ["yes", "", "1. terdaylong", "hello"];
        await renderParts([{ sizes: { 3: 60 }, notes: (number: number): string =>
            (number === 2 ? '<print new-system="yes"/>' : "") + wholeNote.replace("</note>",
            texts[number - 1] ? `<lyric><text>${texts[number - 1]}</text></lyric></note>` : "</note>") }], 4);
        const widths: () => number[] = () => fixture.measuresOfStaff(0).map(measure => measure.minimumStaffEntriesWidth);
        const positions: () => number[] = () => fixture.measuresOfStaff(0).map(measure => measure.PositionAndShape.AbsolutePosition.x);
        const initialPositions: number[] = positions();
        const initialWidths: number[] = widths();
        const initialLayout: [number, number][][] = systemLayout();
        osmd.render();
        expect(widths()).to.deep.equal(initialWidths);
        expect(positions()).to.deep.equal(initialPositions);
        expect(systemLayout()).to.deep.equal(initialLayout);
    });

    it("keeps final-syllable padding at a deferred size change equal to the constant-size control", async () => {
        fixture.container.style.width = "520px";
        const texts: string[] = ["yes", "wonderfully", "new"];
        const syllables: string[] = ["begin", "end", "single"];
        const notes: (number: number) => string = number => wholeNote.replace("</note>",
            `<lyric><syllabic>${syllables[number - 1]}</syllabic><text>${texts[number - 1]}</text></lyric></note>`);
        const layout: [number, number][][] = await renderParts([{ sizes: { 2: 60 }, notes }], 3);
        const widths: number[] = fixture.measuresOfStaff(0).map(measure => measure.minimumStaffEntriesWidth);
        const padding: number = fixture.vfNotesOfStaff(0)[1].paddingRight;
        const control: [number, number][][] = await renderParts([{ notes }], 3);
        expect(fixture.measuresOfStaff(0).map(measure => measure.minimumStaffEntriesWidth)).to.deep.equal(widths);
        expect(fixture.vfNotesOfStaff(0)[1].paddingRight).to.equal(padding);
        expectSameLayout(layout, control);
    });

    for (const perLine of [1, 4]) {
        it(`keeps all three syllables in the drawn word, measures per line=${perLine}`, async () => {
            osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = perLine;
            const lyricNote: (text: string, syllabic: string, duration: number) => string = (text, syllabic, duration) =>
                `<note><pitch><step>C</step><octave>5</octave></pitch><duration>${duration}</duration>` +
                `<lyric><syllabic>${syllabic}</syllabic><text>${text}</text></lyric></note>`;
            const notes: (number: number) => string = number => number === 1 ? lyricNote("yes", "begin", 8) :
                lyricNote("ter", "middle", 4) + lyricNote("day", "end", 4);
            await renderParts([{ sizes: { 2: 60 }, notes }], 2);
            const dashPositions: (lastOnly?: boolean) => number[] = (lastOnly = false) =>
                fixture.systems().slice(lastOnly ? -1 : 0).flatMap(system => system.StaffLines[0].LyricsDashes)
                    .map(dash => dash.PositionAndShape.AbsolutePosition.x);
            for (let render: number = 0; render < 2; render++) {
                osmd.render();
                const entries: GraphicalLyricEntry[] = fixture.systems().flatMap(system => system.StaffLines[0].Measures)
                    .flatMap(measure => measure.staffEntries.flatMap(entry => entry.LyricsEntries));
                expect(entries.length).to.equal(3);
                for (const entry of entries) {
                    expect(entry.ParentLyricWord.GraphicalLyricsEntries).to.have.ordered.members(entries);
                }
                const dashes: number[] = dashPositions();
                const ter: number = entries[1].GraphicalLabel.PositionAndShape.AbsolutePosition.x;
                const day: number = entries[2].GraphicalLabel.PositionAndShape.AbsolutePosition.x;
                expect(dashes.some(x => x > ter && x < day)).to.equal(true);
            }
            const positions: number[] = dashPositions(true);
            await renderParts([{ sizes: { 1: perLine === 1 ? 60 : 100 }, notes }], 2);
            expect(dashPositions(true)).to.deep.equal(positions);
        });

        it(`maps every collapsed rest to the drawn measure, measures per line=${perLine}`, async () => {
            osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = perLine;
            osmd.EngravingRules.DrawRestOnlyMeasuresAsWholeMeasureRest = true;
            osmd.EngravingRules.RenderMultipleRestMeasures = false;
            await renderParts([{ sizes: { 2: 50 }, notes: (): string =>
                "<note><rest/><duration>2</duration><type>quarter</type></note>".repeat(4) }], 3);
            const count: number = osmd.EngravingRules.NoteToGraphicalNoteMapObjectCount;
            for (const lineLength of [perLine, perLine === 1 ? 4 : 1]) {
                osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = lineLength;
                osmd.render();
                const measure: GraphicalMeasure = osmd.GraphicSheet.MeasureList[1][0];
                const drawn: GraphicalNote = measure.staffEntries[0].graphicalVoiceEntries[0].notes[0];
                for (const container of measure.parentSourceMeasure.VerticalSourceStaffEntryContainers) {
                    for (const note of container.StaffEntries[0].VoiceEntries[0].Notes) {
                        expect(osmd.EngravingRules.GNote(note)).to.equal(drawn);
                    }
                }
                osmd.cursor.reset();
                for (let step: number = 0; step < 8; step++) {
                    if (step >= 4) {
                        expect(osmd.cursor.GNotesUnderCursor()).to.have.ordered.members([drawn]);
                    }
                    osmd.cursor.next();
                }
                expect(osmd.EngravingRules.NoteToGraphicalNoteMapObjectCount).to.equal(count);
            }
        });
    }

    for (const [sizes, multipleRests] of [[{ 1: 100, 2: 100 }, true], [{ 1: 75 }, true], [{ 2: 60 }, false]] as const) {
        it(`keeps the graphic on staff visibility changes: sizes=${JSON.stringify(sizes)}, rests=${multipleRests}`, async () => {
            osmd.EngravingRules.RenderMultipleRestMeasures = multipleRests;
            await renderParts([{ sizes, notes: (): string => wholeNote }], 3);
            const measure: GraphicalMeasure = osmd.GraphicSheet.MeasureList[0][0];
            osmd.Sheet.Staves[0].Visible = false;
            expect(osmd.GraphicSheet.StaffScaleChanged).to.equal(false);
            osmd.render();
            expect(osmd.GraphicSheet.MeasureList[0][0]).to.equal(measure);
        });
    }

    it("rebuilds when an override moves between staves", async () => {
        osmd.EngravingRules.StaffSizeFromXML = true;
        osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = 4;
        await osmd.load(sizedScore([
            { sizes: { 5: 60 }, notes: (): string => wholeNote },
            { sizes: { 1: 60 }, notes: (): string => wholeNote }
        ], 8));
        osmd.Sheet.Staves[1].Scale = 0.6;
        osmd.render();
        osmd.Sheet.Staves[0].Scale = 1;
        osmd.Sheet.Staves[1].Scale = undefined;
        osmd.render();
        expect(glyphScale(fixture.systems()[1].StaffLines[0].Measures[0])).to.equal(glyphScale(fixture.systems()[0].StaffLines[0].Measures[0]));
    });

    it("carries lyric overflow through consecutive deferred columns", async () => {
        fixture.container.style.width = "1800px";
        osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = 8;
        const xml: Document = TestUtils.getScore(sample).cloneNode(true) as Document;
        for (const note of Array.from(xml.querySelectorAll("part#P2 note"))) {
            note.insertAdjacentHTML("beforeend", "<lyric><text>Wonderful</text></lyric>");
        }
        const measure: Element = xml.querySelectorAll("part#P2 measure")[4];
        const quarter: Element = measure.querySelector("note");
        quarter.querySelector("duration").textContent = "1";
        quarter.querySelector("type").textContent = "quarter";
        quarter.insertAdjacentHTML("beforeend", "<lyric><text>Wonderful</text></lyric>");
        for (let i: number = 0; i < 3; i++) {
            measure.appendChild(quarter.cloneNode(true));
        }
        osmd.EngravingRules.StaffSizeFromXML = true;
        xml.querySelectorAll("staff-size")[1].textContent = "25";
        await osmd.load(xml);
        osmd.render();
        const layout: [number, number][][] = systemLayout();
        xml.querySelectorAll("staff-size")[1].textContent = "100";
        await osmd.load(xml);
        osmd.render();
        const control: [number, number][][] = systemLayout();
        expectSameLayout([layout[0]], [control[0]]);
    });

    for (const generated of [false, true]) {
        for (const fixedWidth of [false, true]) {
            for (const returns of [false, true]) {
                it(`splits rests at size changes: generated=${generated}, fixed=${fixedWidth}, return=${returns}`, async () => {
                    osmd.EngravingRules.FixedMeasureWidth = fixedWidth;
                    osmd.EngravingRules.AutoGenerateMultipleRestMeasuresFromRestMeasures = generated;
                    const attributes: { [measure: number]: string } = generated ? {} : sixMeasureRest;
                    const sizes: { [measure: number]: number } = returns ? { 8: 60, 10: 100 } : { 8: 60 };
                    await renderParts([{ attributes, notes: restNotes }, { sizes, attributes, notes: restNotes }], 12);
                    expect(systemStartMeasures()).to.include(8);
                    if (returns) {
                        expect(systemStartMeasures()).to.include(10);
                    }
                    expectConsistentMeasures();
                });
            }
        }

        it(`ignores hidden staff size changes in rests and rebuilds on showing: generated=${generated}`, async () => {
            osmd.EngravingRules.StaffSizeFromXML = true;
            osmd.EngravingRules.AutoGenerateMultipleRestMeasuresFromRestMeasures = generated;
            const attributes: { [measure: number]: string } = generated ? {} : sixMeasureRest;
            await osmd.load(sizedScore([
                { attributes, notes: restNotes },
                { sizes: { 8: 60, 10: 100 }, attributes, notes: restNotes }
            ], 12));
            osmd.Sheet.Instruments[1].Visible = false;
            osmd.render();
            expect(osmd.Sheet.SourceMeasures[5].multipleRestMeasures).to.equal(6);
            osmd.Sheet.Instruments[1].Visible = true;
            osmd.render();
            expect(osmd.Sheet.SourceMeasures[5].multipleRestMeasures).to.equal(2);
            expect(osmd.Sheet.SourceMeasures[7].multipleRestMeasures).to.equal(2);
            expect(osmd.Sheet.SourceMeasures[9].multipleRestMeasures).to.equal(2);
        });

        it(`rebuilds rest splits after Staff.Visible changes: generated=${generated}`, async () => {
            osmd.EngravingRules.AutoGenerateMultipleRestMeasuresFromRestMeasures = generated;
            const attributes: { [measure: number]: string } = generated ? {} : sixMeasureRest;
            await renderParts([{ attributes, notes: restNotes }, { sizes: { 8: 60 }, attributes, notes: restNotes }], 12);
            for (const visible of [false, true]) {
                osmd.Sheet.Staves[1].Visible = visible;
                osmd.render();
                const layout: [number, number][][] = systemLayout();
                const lengths: number[] = osmd.Sheet.SourceMeasures.map(measure => measure.multipleRestMeasures);
                const scales: number[][] = fixture.systems().map(system => system.StaffLines.map(line => line.Scale));
                osmd.updateGraphic();
                osmd.render();
                expectSameLayout(layout, systemLayout());
                expect(lengths).to.deep.equal(osmd.Sheet.SourceMeasures.map(measure => measure.multipleRestMeasures));
                expect(scales).to.deep.equal(fixture.systems().map(system => system.StaffLines.map(line => line.Scale)));
            }
        });
    }

    it("defers a size change in an XML rest split to one measure like an ordinary rest", async () => {
        fixture.container.style.width = "1500px";
        osmd.setOptions({ drawUpToMeasureNumber: 6 });
        const layout: [number, number][][] = await renderParts([
            { attributes: sixMeasureRest, notes: restNotes }, { sizes: { 6: 60 }, attributes: sixMeasureRest, notes: restNotes }
        ], 12);
        const scales: number[] = lowerScales();
        expect(osmd.Sheet.SourceMeasures[5].multipleRestMeasures).to.equal(0);
        const control: [number, number][][] = await renderParts([
            { notes: restNotes }, { sizes: { 6: 60 }, notes: restNotes }
        ], 12);
        expectSameLayout(layout, control);
        expect(scales).to.deep.equal(lowerScales());
    });

    it("omits staff scale alternatives from split XML multiple rests", async () => {
        await renderParts([{ attributes: sixMeasureRest, notes: restNotes }, { sizes: { 8: 60 }, attributes: sixMeasureRest, notes: restNotes }], 12);
        const rests: GraphicalMeasure[] = osmd.GraphicSheet.MeasureList.flat().filter(
            measure => measure?.parentSourceMeasure.multipleRestMeasures > 0);
        expect(rests.length).to.be.greaterThan(0);
        expect(rests.some(measure => measure.StaffScaleAlternative !== undefined)).to.equal(false);
    });

    it("breaks at a size change with equal finite fixed widths and multiple rests", async () => {
        osmd.EngravingRules.FixedMeasureWidth = true;
        await renderParts([{ attributes: sixMeasureRest, notes: restNotes }, { sizes: { 5: 60 }, attributes: sixMeasureRest, notes: restNotes }], 12);
        expect(systemStartMeasures()).to.include(5);
        const measures: GraphicalMeasure[] = osmd.GraphicSheet.MeasureList.flat().filter(Boolean);
        const width: number = measures[0].minimumStaffEntriesWidth;
        expect(Number.isFinite(width)).to.equal(true);
        for (const measure of measures) {
            // The builder gives multiple rests their configured width, also without staff sizes.
            const expected: number = measure.parentSourceMeasure.multipleRestMeasures ?
                osmd.EngravingRules.MultipleRestMeasureDefaultWidth : width;
            expect(measure.minimumStaffEntriesWidth).to.equal(expected);
            expect(measure.StaffScaleAlternative).to.equal(undefined);
        }
        expectConsistentMeasures();
    });

    for (const fixedWidth of [true, false]) {
        it(`lays out FixedMeasureWidth = ${fixedWidth} set after load() like a fresh load`, async () => {
            const parts: TestPart[] = [{ notes: (): string => wholeNote },
                { sizes: { 1: 100, 5: 60 }, notes: (measure: number): string => measure % 3 ? wholeNote : accentedEighths }];
            osmd.EngravingRules.FixedMeasureWidth = !fixedWidth;
            await renderParts(parts, 12);
            osmd.EngravingRules.FixedMeasureWidth = fixedWidth;
            osmd.render();
            const layout: [number, number][][] = systemLayout();
            const variants: number = fixture.systems().flatMap(system => system.StaffLines[1].Measures)
                .filter(measure => measure.IsStaffScaleVariant).length;
            const control: [number, number][][] = await renderParts(parts, 12);
            expectSameLayout(layout, control);
            expect(variants).to.equal(fixture.systems().flatMap(system => system.StaffLines[1].Measures)
                .filter(measure => measure.IsStaffScaleVariant).length);
            expectConsistentMeasures();
        });
    }

    it("keeps the graphic when FixedMeasureWidth changes and <staff-size> repeats one size", async () => {
        await renderParts([{ notes: (): string => wholeNote }, { sizes: { 1: 60, 5: 60 }, notes: (): string => wholeNote }], 8);
        osmd.EngravingRules.FixedMeasureWidth = true;
        expect(osmd.GraphicSheet.StaffScaleChanged).to.equal(false);
    });

    it("preserves the builder's chosen minimum width when reformatting variants", async () => {
        osmd.EngravingRules.StaffSizeFromXML = true;
        await osmd.load(TestUtils.getScore(sample));
        osmd.Sheet.MeasureWidthFactor = 1.7;
        const calculator: any = osmd.GraphicSheet.GetCalculator;
        const original: any = calculator.recordStaffScaleColumnWidth;
        const chosen: Map<GraphicalMeasure, number> = new Map();
        calculator.recordStaffScaleColumnWidth = function(measures: GraphicalMeasure[]): void {
            original.call(this, measures);
            for (const measure of measures.filter(Boolean)) {
                chosen.set(measure, measure.minimumStaffEntriesWidth);
            }
        };
        osmd.render();
        const variant: GraphicalMeasure = drawnLowerMeasure(5);
        expect(variant.IsStaffScaleVariant).to.equal(true);
        expect(chosen.has(variant)).to.equal(true);
        expect(variant.minimumStaffEntriesWidth).to.equal(chosen.get(variant));
    });

    it("defers across XML rests when multiple rests are disabled", async () => {
        osmd.EngravingRules.RenderMultipleRestMeasures = false;
        const parts: (sizes: { [measure: number]: number }) => TestPart[] = sizes => [
            { attributes: sixMeasureRest, notes: restNotes }, { sizes, attributes: sixMeasureRest, notes: restNotes }];
        const layout: [number, number][][] = await renderParts(parts({ 1: 100, 5: 60 }), 12);
        const control: [number, number][][] = await renderParts(parts({ 1: 100 }), 12);
        expectSameLayout([layout[0]], [control[0]]);
    });

    it("breaks at generated multiple rests inside a deferred window", async () => {
        fixture.container.style.width = "1400px";
        await renderParts([{ notes: restNotes }, { sizes: { 1: 100, 5: 60 }, notes: restNotes }], 12);
        expect(systemStartMeasures()).to.include(6);
        expectConsistentMeasures();
    });

    it("reads each <staff-size> with the measure it applies from", async () => {
        await osmd.load(TestUtils.getScore(sample));
        const lower: Staff = osmd.Sheet.Staves[1];
        expect(lower.StaffSizeXMLChanges).to.deep.equal([{ measureIndex: 0, size: 100 }, { measureIndex: 4, size: 60 }]);
        expect([0, 3, 4, 15].map(index => lower.getStaffSizeXMLAt(index))).to.deep.equal([100, 100, 60, 60]);
        expect(osmd.Sheet.Staves[0].StaffSizeXMLChanges).to.deep.equal([]);
    });

    it("applies a change within a system from the next system on, without a break", async () => {
        osmd.EngravingRules.StaffSizeFromXML = true;
        await osmd.load(TestUtils.getScore(sample));
        osmd.render();
        expect(systemStartMeasures()).to.deep.equal([1, 12]);
        expect(lowerScales()).to.deep.equal([1, 0.6]);
        expectConsistentMeasures();

        for (let measureNumber: number = 5; measureNumber <= 11; measureNumber++) {
            expect(drawnLowerMeasure(measureNumber).IsStaffScaleVariant).to.equal(true);
        }
        expect(drawnLowerMeasure(4).IsStaffScaleVariant).to.equal(false);
        expect(drawnLowerMeasure(12).IsStaffScaleVariant).to.equal(false);
        expect(glyphScale(drawnLowerMeasure(11))).to.equal(glyphScale(drawnLowerMeasure(4)));
        expect(glyphScale(drawnLowerMeasure(12))).to.be.closeTo(glyphScale(drawnLowerMeasure(4)) * 0.6, 1e-9);

        const variant: GraphicalMeasure = drawnLowerMeasure(5);
        const note: any = variant.staffEntries[0].graphicalVoiceEntries[0].notes[0];
        expect(osmd.EngravingRules.GNote(note.sourceNote)).to.equal(note);
        expect(variant.staffEntries[0].parentVerticalContainer.StaffEntries[1]).to.equal(variant.staffEntries[0]);
        expect(variant.parentSourceMeasure.VerticalMeasureList[1]).to.equal(variant);
    });

    it("chooses the variants again when rendering again", async () => {
        osmd.EngravingRules.StaffSizeFromXML = true;
        await osmd.load(TestUtils.getScore(sample));
        osmd.render();
        osmd.render();
        expect(systemStartMeasures()).to.deep.equal([1, 12]);
        expect(lowerScales()).to.deep.equal([1, 0.6]);
        expectConsistentMeasures();
        osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = 4;
        osmd.render();
        expect(systemStartMeasures()).to.deep.equal([1, 5, 9, 13]);
        expect(lowerScales()).to.deep.equal([1, 0.6, 0.6, 0.6]);
        expectConsistentMeasures();
        expect(osmd.GraphicSheet.MeasureList.flat().some(measure => measure?.IsStaffScaleVariant)).to.equal(false);
    });

    for (const [removeFirst, perLine, starts, scales] of [
        [true, undefined, [1, 12], [1, 0.6]],
        [false, 3, [1, 4, 7, 10, 13, 16], [1, 1, 0.6, 0.6, 0.6, 0.6]],
    ] as const) {
        it(`defers mid-system changes, remove initial size=${removeFirst}, measures per line=${perLine}`, async () => {
            const xml: Document = TestUtils.getScore(sample).cloneNode(true) as Document;
            if (removeFirst) {
                xml.querySelector("staff-size").remove();
            }
            osmd.EngravingRules.StaffSizeFromXML = true;
            osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = perLine;
            await osmd.load(xml);
            osmd.render();
            expect(systemStartMeasures()).to.deep.equal(starts);
            expect(lowerScales()).to.deep.equal(scales);
            expectConsistentMeasures();
        });
    }

    it("keeps the tie and the lyric word that go on into a variant", async () => {
        const xml: Document = TestUtils.getScore(sample).cloneNode(true) as Document;
        const lowerNotes: Element[] = Array.from(xml.querySelectorAll("part#P2 note"));
        const [m4, m5] = [lowerNotes[3], lowerNotes[4]];
        m5.querySelector("step").textContent = m4.querySelector("step").textContent;
        m4.insertAdjacentHTML("beforeend", "<tie type=\"start\"/><notations><tied type=\"start\"/></notations>" +
            "<lyric number=\"1\"><syllabic>begin</syllabic><text>Sing</text></lyric>");
        m5.insertAdjacentHTML("beforeend", "<tie type=\"stop\"/><notations><tied type=\"stop\"/></notations>" +
            "<lyric number=\"1\"><syllabic>end</syllabic><text>ing</text></lyric>");
        osmd.EngravingRules.StaffSizeFromXML = true;
        await osmd.load(new DOMParser().parseFromString(new XMLSerializer().serializeToString(xml), "application/xml"));
        osmd.render();
        const variant: GraphicalMeasure = drawnLowerMeasure(5);
        expect(variant.IsStaffScaleVariant).to.equal(true);
        const tie: any = drawnLowerMeasure(4).staffEntries[0].GraphicalTies[0];
        expect(tie.EndNote.parentVoiceEntry.parentStaffEntry.parentMeasure).to.equal(variant);
        const lyric: any = variant.staffEntries[0].LyricsEntries[0];
        expect(lyric.ParentLyricWord.GraphicalLyricsEntries).to.deep.equal([drawnLowerMeasure(4).staffEntries[0].LyricsEntries[0], lyric]);
    });

    it("keeps Staff.Scale winning for every measure, without variants", async () => {
        osmd.EngravingRules.StaffSizeFromXML = true;
        await osmd.load(TestUtils.getScore(sample));
        osmd.Sheet.Staves[1].Scale = 0.8;
        osmd.render();
        expect(lowerScales().every(scale => scale === 0.8)).to.equal(true);
        expect(osmd.GraphicSheet.MeasureList.flat().some(measure => measure?.StaffScaleAlternative)).to.equal(false);
    });

    it("creates the graphic again when StaffSizeFromXML is set after loading, also if the last size is 100", async () => {
        const xml: Document = TestUtils.getScore(sample).cloneNode(true) as Document;
        const sizes: NodeListOf<Element> = xml.querySelectorAll("staff-size");
        sizes[0].textContent = "60";
        sizes[1].textContent = "100";
        await osmd.load(xml);
        osmd.render();
        osmd.EngravingRules.StaffSizeFromXML = true;
        osmd.render();
        expect(lowerScales()[0]).to.equal(0.6);
        expect(lowerScales().slice(1).every(scale => scale === 1)).to.equal(true);
        expectConsistentMeasures();
        expect(glyphScale(drawnLowerMeasure(1))).to.be.closeTo(glyphScale(drawnLowerMeasure(16)) * 0.6, 1e-9);
    });

    for (const enabled of [false, true]) {
        it(`draws default-size measures without variants, XML sizes enabled=${enabled}`, async () => {
            const xml: Document = TestUtils.getScore(sample).cloneNode(true) as Document;
            if (enabled) {
                xml.querySelectorAll("staff-size")[1].textContent = "100";
            }
            osmd.EngravingRules.StaffSizeFromXML = enabled;
            await osmd.load(xml);
            osmd.render();
            expect(systemStartMeasures()).to.deep.equal([1, 12]);
            expect(lowerScales()).to.deep.equal([1, 1]);
            expect(osmd.GraphicSheet.MeasureList.flat().some(measure => measure?.StaffScaleAlternative)).to.equal(false);
        });
    }

    /** Each system's measure numbers and their widths. */
    function systemLayout(): [number, number][][] {
        return fixture.systems().map(system => system.StaffLines[0].Measures.map(measure =>
            [measure.MeasureNumber, measure.PositionAndShape.Size.width] as [number, number]));
    }

    function expectSameLayout(actual: [number, number][][], expected: [number, number][][]): void {
        expect(actual.map(system => system.map(([number]) => number))).to.deep.equal(expected.map(system => system.map(([number]) => number)));
        actual.flat().forEach(([number, width], index) => expect(width, `measure ${number}`).to.be.closeTo(expected.flat()[index][1], 1e-6));
    }

    async function renderParts(parts: TestPart[], measureCount: number): Promise<[number, number][][]> {
        osmd.EngravingRules.StaffSizeFromXML = true;
        await osmd.load(sizedScore(parts, measureCount));
        osmd.render();
        return systemLayout();
    }

    for (const [name, width, perLine, sizesA, sizesB, controlB, mixed] of [
        // the second system starts with A at 1 and B at 0.6, and B grows within it
        ["B grows within a system after A did", 1600, undefined, { 1: 60, 3: 100 }, { 1: 60, 10: 100 }, { 1: 60 }, 10],
        // the second system has A at 1 after the shrink, and B shrinks within it
        ["A shrinks, then B within the next system", 1800, 3, { 1: 300, 3: 100 }, { 1: 100, 5: 60 }, { 1: 100 }, 5],
    ] as const) {
        it(`gives a column of main measures and variants its own width: ${name}`, async () => {
            fixture.container.style.width = `${width}px`;
            osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = perLine;
            const parts: (sizes: { [measure: number]: number }) => TestPart[] = sizes => [
                { sizes: sizesA, notes: (): string => accentedEighths }, { sizes, notes: (): string => accentedEighths }];
            const layout: [number, number][][] = await renderParts(parts(sizesB), 20);
            const system: number = layout.findIndex(measures => measures.some(([number]) => number === mixed));
            const drawn: GraphicalMeasure[] = fixture.systems()[system].StaffLines.map(line => line.Measures.find(m => m.MeasureNumber === mixed));
            expect(drawn.map(measure => measure.IsStaffScaleVariant)).to.deep.equal([false, true]);
            // the same staff scales without B's change, so without variants in B
            const control: [number, number][][] = await renderParts(parts(controlB), 20);
            expectSameLayout(layout.slice(0, system + 1), control.slice(0, system + 1));
        });
    }

    it("looks ahead at the next measure's key signature in the size of the current system", async () => {
        fixture.container.style.width = "600px";
        const parts: (sizes: { [measure: number]: number }) => TestPart[] = sizes => [
            { attributes: { 5: "<key><fifths>7</fifths></key>" }, notes: (): string => wholeNote },
            { sizes, attributes: { 5: "<key><fifths>7</fifths></key>" }, notes: (): string => wholeNote }];
        const layout: [number, number][][] = await renderParts(parts({ 1: 60, 5: 200 }), 12);
        const control: [number, number][][] = await renderParts(parts({ 1: 60 }), 12);
        expect(layout[0].map(([number]) => number)).to.deep.equal(control[0].map(([number]) => number));
        expect(layout[0].length).to.equal(5); // measures 1-4 and the courtesy key signature
    });

    for (const withInitialSize of [false, true]) {
        it(`creates the graphic again when Staff.Scale is set or cleared, initial XML size=${withInitialSize}`, async () => {
            const xml: Document = TestUtils.getScore(sample).cloneNode(true) as Document;
            if (!withInitialSize) {
                xml.querySelector("staff-size").remove();
            }
            osmd.EngravingRules.StaffSizeFromXML = true;
            await osmd.load(xml);
            osmd.render();
            const normalGlyphScale: number = glyphScale(drawnLowerMeasure(1));
            osmd.Sheet.Staves[1].Scale = 0.6;
            osmd.render();
            expect(glyphScale(drawnLowerMeasure(1))).to.be.closeTo(normalGlyphScale * 0.6, 1e-9);
            osmd.Sheet.Staves[1].Scale = undefined;
            osmd.render();
            expect(glyphScale(drawnLowerMeasure(1))).to.equal(normalGlyphScale);
            expect(lowerScales()).to.deep.equal([1, 0.6]);
        });
    }

    it("hides the hidden notes of the variants, also after rendering at another width", async () => {
        const xml: Document = TestUtils.getScore(sample).cloneNode(true) as Document;
        xml.querySelectorAll("note").forEach(note => note.setAttribute("print-object", "no"));
        osmd.EngravingRules.StaffSizeFromXML = true;
        await osmd.load(xml);
        for (const width of ["1000px", "700px"]) {
            fixture.container.style.width = width;
            osmd.render();
            expect(fixture.systems().flatMap(system => system.StaffLines[1].Measures).some(m => m.IsStaffScaleVariant)).to.equal(true);
            for (const measure of fixture.systems().flatMap(system => system.StaffLines.flatMap(line => line.Measures))) {
                const vfNote: any = (measure.staffEntries[0].graphicalVoiceEntries[0] as VexFlowVoiceEntry).vfStaveNote;
                expect(vfNote.note_heads[0].getStyle()?.fillStyle, `measure ${measure.MeasureNumber}`).to.equal("#00000000");
            }
        }
    });

    it("keeps the note map size across renders", async () => {
        osmd.EngravingRules.StaffSizeFromXML = true;
        await osmd.load(TestUtils.getScore(sample));
        osmd.render();
        const count: number = osmd.EngravingRules.NoteToGraphicalNoteMapObjectCount;
        for (const perLine of [4, undefined, 3, undefined]) {
            osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = perLine;
            osmd.render();
            expect(osmd.EngravingRules.NoteToGraphicalNoteMapObjectCount).to.equal(count);
        }
        const variant: GraphicalMeasure = drawnLowerMeasure(5);
        expect(variant.IsStaffScaleVariant).to.equal(true);
        const note: any = variant.staffEntries[0].graphicalVoiceEntries[0].notes[0];
        expect(osmd.EngravingRules.GNote(note.sourceNote)).to.equal(note);
    });

    it("drops the variants of an earlier render outside the draw range", async () => {
        osmd.EngravingRules.StaffSizeFromXML = true;
        await osmd.load(TestUtils.getScore(sample));
        osmd.render();
        osmd.setOptions({ drawUpToMeasureNumber: 4 });
        osmd.render();
        expect(osmd.GraphicSheet.MeasureList.flat().some(measure => measure?.IsStaffScaleVariant)).to.equal(false);
    });

    it("gives a cross-staff beam in a variant the variant's scale", async () => {
        const xml: Document = TestUtils.getScore("test_beam_cross_staff_starting_in_upper_staff.musicxml").cloneNode(true) as Document;
        const measure: Element = xml.querySelector("measure");
        measure.querySelector("barline").remove();
        for (let number: number = 4; number >= 2; number--) {
            const copy: Element = measure.cloneNode(true) as Element;
            copy.setAttribute("number", `${number}`);
            copy.querySelector("attributes").innerHTML = number === 3 ?
                "<staff-details number=\"1\"><staff-size>60</staff-size></staff-details>" +
                "<staff-details number=\"2\"><staff-size>60</staff-size></staff-details>" : "";
            measure.after(copy);
        }
        osmd.EngravingRules.StaffSizeFromXML = true;
        await osmd.load(xml);
        osmd.render();
        const beamWidth: (number: number) => number = number => {
            const lower: VexFlowMeasure = drawnLowerMeasure(number) as VexFlowMeasure;
            return (lower as any).crossStaffBeams[0][1].render_options.beam_width;
        };
        expect(drawnLowerMeasure(3).IsStaffScaleVariant).to.equal(true);
        expect(beamWidth(3)).to.equal(beamWidth(1));
    });

    describe("breaks the system where no variant fits", () => {
        it("at a second change within the system", async () => {
            await renderParts([{ notes: (): string => wholeNote }, { sizes: { 1: 100, 3: 60, 5: 80 }, notes: (): string => wholeNote }], 8);
            expect(systemStartMeasures()).to.include(5);
            expect(systemStartMeasures()).not.to.include(3);
            expectConsistentMeasures();
        });

        it("after the variants' 16 measures", async () => {
            fixture.container.style.width = "3000px";
            osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = 24;
            await renderParts([{ notes: (): string => wholeNote }, { sizes: { 1: 100, 3: 60 }, notes: (): string => wholeNote }], 24);
            expect(systemStartMeasures()).to.deep.equal([1, 19]);
            expectConsistentMeasures();
        });

        it("at a multiple rest measure of the XML", async () => {
            const multiRest: { [measure: number]: string } = { 4: "<measure-style><multiple-rest>3</multiple-rest></measure-style>" };
            const notes: (measure: number) => string = measure => restNotes(measure, 4, 6);
            await renderParts([{ attributes: multiRest, notes }, { sizes: { 1: 100, 3: 60 }, attributes: multiRest, notes }], 8);
            expect(systemStartMeasures()).to.include(4);
            expectConsistentMeasures();
        });
    });
});
