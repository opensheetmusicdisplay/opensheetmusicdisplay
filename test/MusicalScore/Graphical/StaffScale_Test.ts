
import { StaffScaleFixture } from "../../Util/StaffScaleFixture";
import { Staff } from "../../../src/MusicalScore/VoiceData/Staff";
import { EngravingRules } from "../../../src/MusicalScore/Graphical/EngravingRules";
import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";
import { StaffLine } from "../../../src/MusicalScore/Graphical/StaffLine";
import { VexFlowMeasure } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowMeasure";
import { VexFlowVoiceEntry } from "../../../src/MusicalScore/Graphical/VexFlow/VexFlowVoiceEntry";

describe("Staff scale (Staff.Scale, EngravingRules.StaffSizeFromXML)", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();
    let osmd: OpenSheetMusicDisplay;

    beforeEach(async () => {
        osmd = fixture.osmd;
        await osmd.load(TestUtils.getScore("test_staff_size_60_lyrics_dynamics.musicxml"));
    });

    function staffLines(): StaffLine[] {
        return osmd.GraphicSheet.MusicPages[0].MusicSystems[0].StaffLines;
    }

    it("uses the larger adjacent scale for the minimum staff gap", async () => {
        const xml: Document = TestUtils.getScore("test_staff_size_60_lyrics_dynamics.musicxml").cloneNode(true) as Document;
        for (const element of Array.from(xml.querySelectorAll("lyric, direction"))) {
            element.remove();
        }
        await osmd.load(xml);
        osmd.EngravingRules.MinimumStaffLineDistance = 30;
        osmd.EngravingRules.SnapStafflinesToCrispPixels = false;
        const gap: () => number = (): number => {
            const [upper, lower] = staffLines();
            return lower.PositionAndShape.RelativePosition.y - upper.PositionAndShape.RelativePosition.y - upper.RulesStaffHeight;
        };
        osmd.render();
        const full: number = gap();
        osmd.Sheet.Staves[0].Scale = 0.6;
        osmd.render();
        expect(gap()).to.be.closeTo(full, 0.001);
        osmd.Sheet.Staves[1].Scale = 0.6;
        osmd.render();
        expect(gap()).to.be.closeTo(full * 0.6, 0.001);
    });

    it("resolves graphical measure scales and defaults missing parent staves to 1", () => {
        osmd.render();
        const measure: VexFlowMeasure = staffLines()[0].Measures[0] as VexFlowMeasure;
        osmd.Sheet.Staves[0].Scale = 0.6;
        expect(measure.getStaffScale(osmd.EngravingRules)).to.equal(0.6);
        const detached: VexFlowMeasure = Object.create(VexFlowMeasure.prototype);
        expect(detached.getStaffScale(osmd.EngravingRules)).to.equal(1);
    });

    it("clamps explicit scales to the configured minimum and maximum", () => {
        const staff: Staff = osmd.Sheet.Staves[0];
        const rules: EngravingRules = osmd.EngravingRules;
        rules.MinimumStaffScale = 0.4;
        rules.MaximumStaffScale = 1.5;
        staff.Scale = 0.1;
        expect(staff.getEffectiveScale(rules)).to.equal(0.4);
        staff.Scale = 3;
        expect(staff.getEffectiveScale(rules)).to.equal(1.5);
    });

    for (const [minimum, maximum] of [[2, 4], [0.25, 0.5]]) {
        it(`keeps an unset staff at scale 1 with MinimumStaffScale ${minimum} and MaximumStaffScale ${maximum}`, () => {
            const rules: EngravingRules = osmd.EngravingRules;
            rules.MinimumStaffScale = minimum;
            rules.MaximumStaffScale = maximum;
            const [sized, unsized] = osmd.Sheet.Staves; // <staff-size> 60 and none
            expect(sized.getEffectiveScale(rules)).to.equal(1);
            expect(unsized.getEffectiveScale(rules)).to.equal(1);
            rules.StaffSizeFromXML = true;
            expect(sized.getEffectiveScale(rules)).to.equal(Math.min(Math.max(0.6, minimum), maximum));
            expect(unsized.getEffectiveScale(rules)).to.equal(1);
        });
    }

    for (const limit of ["MinimumStaffScale", "MaximumStaffScale"]) {
        for (const value of [0, -1, NaN, Infinity, -Infinity]) {
            it(`treats ${limit} = ${value} as unset and renders an arpeggio`, async () => {
                await osmd.load(TestUtils.getScore("test_grace_note_arpeggio_ysaye.musicxml"));
                const rules: EngravingRules = osmd.EngravingRules;
                const staff: Staff = osmd.Sheet.Staves[0];
                (rules as any)[limit] = value;
                for (const [scale, expected] of [[0.5, 0.5], [0.1, 0.25], [10, 4], [undefined, 1]]) {
                    staff.Scale = scale;
                    expect(staff.getEffectiveScale(rules), `Scale ${scale}`).to.equal(expected);
                }
                staff.Scale = 0.5;
                osmd.render();
                expect(fixture.measuresOfStaff(0)[0].getStaffScale(rules)).to.equal(0.5);
                expect(staffLines()[0].Scale).to.equal(0.5);
            });
        }
    }

    for (const value of ["80invalid", "", "Infinity", "0", "-5"]) {
        it(`ignores malformed staff-size content '${value}'`, async () => {
            const xml: Document = TestUtils.getScore("test_staff_size_60_lyrics_dynamics.musicxml").cloneNode(true) as Document;
            xml.querySelector("staff-size").textContent = value;
            await osmd.load(xml);
            expect(osmd.Sheet.Staves[0].StaffSizeXMLChanges).to.deep.equal([]);
        });
    }

    for (const scaling of [undefined, "75", "invalid", "80invalid", "0", "-5"]) {
        it(`reads a staff-size value with scaling=${scaling} taking precedence when present`, async () => {
            const xml: Document = TestUtils.getScore("test_staff_size_60_lyrics_dynamics.musicxml").cloneNode(true) as Document;
            const size: Element = xml.querySelector("staff-size");
            size.textContent = "60";
            if (scaling) {
                size.setAttribute("scaling", scaling);
            }
            osmd.EngravingRules.StaffSizeFromXML = true;
            await osmd.load(xml);
            expect(osmd.Sheet.Staves[0].getEffectiveScale(osmd.EngravingRules)).to.equal(scaling === "75" ? 0.75 : 0.6);
        });
    }

    for (const decimalCandidate of ["0x50", "0b101", "1e2", "Infinity", "+Infinity", "0o17", "5."]) {
        const accepted: boolean = decimalCandidate === "5.";
        it(`reads ${decimalCandidate} in a staff-size as ${accepted ? "a decimal" : "invalid"}, as scaling and as value`, async () => {
            osmd.EngravingRules.StaffSizeFromXML = true;
            for (const [scaling, value, expected] of [[decimalCandidate, "60", accepted ? 5 : 60], [undefined, decimalCandidate, accepted ? 5 : undefined],
                                                      ["75", decimalCandidate, 75], [decimalCandidate, decimalCandidate, accepted ? 5 : undefined]]) {
                const xml: Document = TestUtils.getScore("test_staff_size_60_lyrics_dynamics.musicxml").cloneNode(true) as Document;
                const size: Element = xml.querySelector("staff-size");
                size.textContent = ` ${value} `;
                if (scaling !== undefined) {
                    size.setAttribute("scaling", scaling as string);
                }
                await osmd.load(xml);
                expect(osmd.Sheet.Staves[0].StaffSizeXMLChanges.map(change => change.size), `scaling=${scaling}, value ${value}`)
                    .to.deep.equal(expected === undefined ? [] : [expected]);
            }
        });
    }

    it("keeps TAB scale at one and its default staff positions equal to develop", async () => {
        await osmd.load(TestUtils.getScore("test_staff_scale_tab_dynamics_below.musicxml"));
        osmd.render();
        // develop build, 1000px container: relative staff origins in OSMD units.
        expect(staffLines().map(line => line.PositionAndShape.RelativePosition.y)).to.deep.equal([0, 10.4]);
        const tab: Staff = osmd.Sheet.Staves[0];
        tab.Scale = 0.5;
        tab.StaffSizeXMLChanges = [{ measureIndex: 0, size: 60 }];
        osmd.EngravingRules.StaffSizeFromXML = true;
        expect(tab.getEffectiveScale(osmd.EngravingRules)).to.equal(1);
        tab.Scale = undefined;
        expect(tab.getEffectiveScale(osmd.EngravingRules)).to.equal(1);
    });

    type MeasureSizes = { measureScale: number, lineScale: number, lineSpacingPx: number, lyricHeights: number[] };

    function measureSizes(): MeasureSizes[] {
        return fixture.measuresOfStaff(0).map((measure: VexFlowMeasure) => ({
            measureScale: measure.getStaffScale(osmd.EngravingRules),
            lineScale: measure.ParentStaffLine.Scale,
            lineSpacingPx: measure.getVFStave().getSpacingBetweenLines(),
            lyricHeights: measure.staffEntries.flatMap(entry => entry.LyricsEntries.map(lyric => lyric.GraphicalLabel.Label.fontHeight)),
        }));
    }

    it("keeps scale one in all measures of a staff that changes to TAB, also before the TAB clef", async () => {

        osmd.EngravingRules.StaffSizeFromXML = true;
        await osmd.load(TestUtils.getScore("test_staff_scale_mixed_tab.musicxml"));
        const staff: Staff = osmd.Sheet.Staves[0];
        expect(staff.StaffSizeXMLChanges.map(change => change.size)).to.deep.equal([50]);
        expect(staff.hasTabClef).to.equal(true);
        expect(staff.getEffectiveScale(osmd.EngravingRules)).to.equal(1);
        osmd.render();
        const lyricsHeight: number = osmd.EngravingRules.LyricsHeight;
        const expected: MeasureSizes[] = [
            { measureScale: 1, lineScale: 1, lineSpacingPx: 10, lyricHeights: [lyricsHeight] },
            { measureScale: 1, lineScale: 1, lineSpacingPx: 13, lyricHeights: [lyricsHeight] },
            { measureScale: 1, lineScale: 1, lineSpacingPx: 13, lyricHeights: [] },
        ];
        expect(measureSizes()).to.deep.equal(expected);
        expect(fixture.measuresOfStaff(0).map(measure => measure.isTabMeasure)).to.deep.equal([false, true, true]);

        for (const scale of [1, 0.5]) {
            staff.Scale = scale;
            osmd.render();
            const rendered: object[] = measureSizes();
            expect(rendered, `render() at Scale ${scale}`).to.deep.equal(expected);
            osmd.updateGraphic();
            osmd.render();
            expect(measureSizes(), `rebuilt at Scale ${scale}`).to.deep.equal(rendered);
        }
    });

    it("keeps the scale of a staff without a TAB clef", async () => {
        osmd.EngravingRules.StaffSizeFromXML = true;
        const xml: Document = TestUtils.getScore("test_staff_scale_mixed_tab.musicxml").cloneNode(true) as Document;
        xml.querySelectorAll("measure")[1].querySelector("attributes").remove();
        await osmd.load(xml);
        expect(osmd.Sheet.Staves[0].hasTabClef).to.equal(false);
        expect(osmd.Sheet.Staves[0].getEffectiveScale(osmd.EngravingRules)).to.equal(0.5);
    });

    function sizes(staffLine: StaffLine): { staffHeight: number; lineSpacingPx: number; glyphScale: number; stemPx: number;
                                           lyricHeight: number; dynamicHeight: number; } {
        const measure: VexFlowMeasure = staffLine.Measures[0] as VexFlowMeasure;
        const firstEntry: VexFlowVoiceEntry = measure.staffEntries[0].graphicalVoiceEntries[0] as VexFlowVoiceEntry;
        const vfNote: any = firstEntry.vfStaveNote;
        const dynamic: any = staffLine.AbstractExpressions.find((expression: any) => expression.label);
        return {
            staffHeight: staffLine.StaffHeight,
            lineSpacingPx: measure.getVFStave().getSpacingBetweenLines(),
            glyphScale: vfNote.render_options.glyph_font_scale,
            stemPx: vfNote.getStemLength(),
            lyricHeight: measure.staffEntries[0].LyricsEntries[0].GraphicalLabel.Label.fontHeight,
            dynamicHeight: dynamic.label.Label.fontHeight,
        };
    }

    it("reads <staff-size>, but draws all staves in the same size by default", () => {
        expect(osmd.Sheet.Staves[0].StaffSizeXMLChanges).to.deep.equal([{ measureIndex: 0, size: 60 }]);
        expect(osmd.Sheet.Staves[1].StaffSizeXMLChanges).to.deep.equal([]);
        osmd.render();
        const [small, normal] = staffLines();
        expect(small.Scale).to.equal(1);
        expect(sizes(small)).to.deep.equal(sizes(normal));
    });

    it("lets Staff.Scale override the size from the MusicXML", () => {
        osmd.EngravingRules.StaffSizeFromXML = true;
        osmd.Sheet.Staves[0].Scale = 1;
        osmd.Sheet.Staves[1].Scale = 0.5;
        osmd.render();
        const [first, second] = staffLines();
        expect(first.Scale).to.equal(1);
        expect(second.Scale).to.equal(0.5);
        expect(second.StaffHeight).to.be.closeTo(2, 0.001);
    });

    it("reserves less measure space for wide lyrics on smaller staves", async () => {
        const xml: Document = TestUtils.getScore("test_staff_size_60_lyrics_dynamics.musicxml").cloneNode(true) as Document;
        for (const text of Array.from(xml.querySelectorAll("lyric text"))) {
            text.textContent = "A very wide lyric demanding extra measure space";
        }
        await osmd.load(xml);
        osmd.EngravingRules.MaximumLyricsElongationFactor = 100;
        osmd.render();
        const full: number = staffLines()[0].Measures[0].minimumStaffEntriesWidth;
        osmd.Sheet.Staves.forEach(staff => staff.Scale = 0.6);
        osmd.render();
        expect(staffLines()[0].Measures[0].minimumStaffEntriesWidth).to.be.lessThan(full * 0.8);
    });

    it("moves the staff below a smaller staff up by the height it saves", () => {
        osmd.render();
        const distanceAt100: number = staffLines()[1].PositionAndShape.RelativePosition.y;
        osmd.Sheet.Staves[0].Scale = 0.6;
        osmd.render();
        const distanceAt60: number = staffLines()[1].PositionAndShape.RelativePosition.y;
        expect(distanceAt60).to.be.lessThan(distanceAt100 - 4 * 0.4);
    });

    it("applies a changed Staff.Scale with render() alone, and undoes it", () => {
        osmd.render();
        const before: ReturnType<typeof sizes> = sizes(staffLines()[0]);
        osmd.Sheet.Staves[0].Scale = 0.6;
        osmd.render();
        expect(staffLines()[0].Scale).to.equal(0.6);
        const scaled: ReturnType<typeof sizes> = sizes(staffLines()[0]);
        for (const key of Object.keys(before)) {
            expect(scaled[key], key).to.be.closeTo(before[key] * 0.6, 0.001);
        }
        osmd.Sheet.Staves[0].Scale = undefined;
        osmd.render();
        expect(staffLines()[0].Scale).to.equal(1);
        expect(sizes(staffLines()[0])).to.deep.equal(before);
    });
});
