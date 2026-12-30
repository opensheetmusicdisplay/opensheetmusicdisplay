import { StaffScaleFixture } from "../../Util/StaffScaleFixture";
import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { GraphicalDashes } from "../../../src/MusicalScore/Graphical/GraphicalDashes";
import { EngravingRules } from "../../../src/MusicalScore/Graphical/EngravingRules";
import { MusicSystem } from "../../../src/MusicalScore/Graphical/MusicSystem";

describe("Staff scale: dashed lines after texts", () => {
    const fixture: StaffScaleFixture = StaffScaleFixture.register();
    const laterScale: number = 0.5;
    const isTempo: (dashes: GraphicalDashes) => boolean = dashes => dashes.TextLabel.SVGClass === "osmd-tempo";

    /** Renders the dashes sample with a 50% <staff-size> from measure 4 on, where the second system starts at the default width. */
    async function renderHalfSizeFromMeasure4(): Promise<MusicSystem[]> {
        const xml: Document = TestUtils.getScore("test_dashes_cresc_dim_tempo_system_break.musicxml").cloneNode(true) as Document;
        xml.querySelector('measure[number="4"]').insertAdjacentHTML("afterbegin",
            "<attributes><staff-details><staff-size>50</staff-size></staff-details></attributes>");
        fixture.osmd.EngravingRules.StaffSizeFromXML = true;
        await fixture.osmd.load(xml);
        fixture.osmd.render();
        return fixture.systems();
    }

    it("takes the scale of a continuation part from its own staffline, also where it differs from the text's", async () => {
        const rules: EngravingRules = fixture.osmd.EngravingRules;
        const systems: MusicSystem[] = await renderHalfSizeFromMeasure4();
        expect(systems.length).to.be.greaterThan(1);
        const allDashes: GraphicalDashes[] = systems.flatMap(system => system.StaffLines.flatMap(staffLine => staffLine.ExpressionDashes));
        const words: GraphicalDashes[] = allDashes.filter(dashes => !isTempo(dashes));
        const parts: GraphicalDashes[] = words.filter(dashes => dashes.IsContinuation);
        expect(parts.length).to.be.greaterThan(0);
        for (const part of parts) {
            expect(systems.indexOf(part.ParentStaffLine.ParentMusicSystem)).to.be.greaterThan(0);
            expect(part.DashLength, `continuation of "${part.TextLabel.Label.text}"`).to.be.closeTo(
                rules.ExpressionDashesDashLength * laterScale, 1e-9);
        }

        for (const line of words.filter(dashes => !dashes.IsContinuation && dashes.ParentStaffLine.ParentMusicSystem === systems[0])) {
            expect(line.DashLength, `line after "${line.TextLabel.Label.text}"`).to.equal(rules.ExpressionDashesDashLength);
        }
        // a tempo line keeps the system's size on the scaled staff
        const tempoLines: GraphicalDashes[] = allDashes.filter(isTempo);
        expect(tempoLines.map(dashes => dashes.TextLabel.Label.text)).to.include("rit.");
        for (const line of tempoLines) {
            expect(line.ParentStaffLine.Scale).to.equal(laterScale);
            expect(line.DashLength, `line after "${line.TextLabel.Label.text}"`).to.equal(rules.ExpressionDashesDashLength);
        }
    });

    it("sizes the reminder text of a continuation part for its own staffline, a tempo text's for the system", async () => {
        const rules: EngravingRules = fixture.osmd.EngravingRules;
        rules.RenderExpressionDashesContinuationText = true;
        rules.RenderXMeasuresPerLineAkaSystem = 1; // "dim." (measures 3-4) and "rit." (11-12) cross a system break
        const allDashes: GraphicalDashes[] = (await renderHalfSizeFromMeasure4()).flatMap(system =>
            system.StaffLines.flatMap(staffLine => staffLine.ExpressionDashes));
        const parts: GraphicalDashes[] = allDashes.filter(dashes => dashes.ContinuationLabel);
        expect(parts.map(part => part.TextLabel.Label.text)).to.include.members(["dim.", "rit."]);
        for (const part of parts) {
            const textScale: number = allDashes.find(dashes => dashes.Dashes === part.Dashes && !dashes.IsContinuation).ParentStaffLine.Scale;
            const ratio: number = isTempo(part) ? 1 : part.ParentStaffLine.Scale / textScale;
            expect(part.ContinuationLabel.Label.fontHeight / part.TextLabel.Label.fontHeight,
                   `reminder of "${part.TextLabel.Label.text}"`).to.be.closeTo(ratio, 1e-9);
            if (isTempo(part)) {
                expect(part.DashLength).to.equal(rules.ExpressionDashesDashLength);
            }
        }
    });
});
