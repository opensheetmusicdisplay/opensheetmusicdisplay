import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { OpenSheetMusicDisplay } from "../../../src/OpenSheetMusicDisplay/OpenSheetMusicDisplay";

describe("Lyrics elongation", () => {
    let container: HTMLElement;
    let osmd: OpenSheetMusicDisplay;

    beforeEach(() => {
        container = TestUtils.getDivElement(document);
        osmd = TestUtils.createOpenSheetMusicDisplay(container);
    });
    afterEach(() => {
        osmd.clear();
        container.remove();
    });

    // The lyric at the end of measure 1 carries over into measure 2, which used to stretch measure 2 to 2.5 times its width (#2041).
    it("stretches two measures with the same notes and lyrics by the same factor", async () => {
        const note: (step: string, voice: number, syllabic?: string, text?: string) => string = (step, voice, syllabic, text) =>
            `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration><voice>${voice}</voice><type>quarter</type>
            ${text ? `<lyric><syllabic>${syllabic}</syllabic><text>${text}</text></lyric>` : ""}</note>`;
        const notes: string = note("C", 1, "begin", "Rain") + note("C", 1, "end", "ing") + note("C", 1, "single", "cloud") +
            "<backup><duration>3</duration></backup>" + note("D", 2).repeat(3);
        // With this spacing, the last lyric starts just after the end of the unstretched measure.
        osmd.EngravingRules.HorizontalBetweenLyricsDistance = 0.25;
        osmd.EngravingRules.VoiceSpacingMultiplierVexflow = 0.62;
        osmd.EngravingRules.VoiceSpacingAddendVexflow = 3;
        await osmd.load(`<?xml version="1.0" encoding="UTF-8"?>
            <score-partwise version="4.0">
                <part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list>
                <part id="P1">
                    <measure number="1">
                        <attributes><divisions>1</divisions><time><beats>3</beats><beat-type>4</beat-type></time></attributes>
                        ${notes}
                    </measure>
                    <measure number="2">${notes}</measure>
                </part>
            </score-partwise>`);
        osmd.render();

        const [width1, width2]: number[] = osmd.GraphicSheet.MeasureList.map(([measure]) => measure.minimumStaffEntriesWidth);
        expect(width2).to.be.closeTo(width1, 0.01);
    });
});
