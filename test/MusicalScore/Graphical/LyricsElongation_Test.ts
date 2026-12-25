import { expect } from "vitest";
import { TestUtils } from "../../Util/TestUtils";
import { BoundingBox } from "../../../src/MusicalScore/Graphical/BoundingBox";
import { GraphicalMeasure } from "../../../src/MusicalScore/Graphical/GraphicalMeasure";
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
        const lyricNote: (step: string, voice: number, syllabic?: string, text?: string) => string = (step, voice, syllabic, text) =>
            `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration><voice>${voice}</voice><type>quarter</type>
            ${text ? `<lyric><syllabic>${syllabic}</syllabic><text>${text}</text></lyric>` : ""}</note>`;
        const notes: string = lyricNote("C", 1, "begin", "Rain") + lyricNote("C", 1, "end", "ing") + lyricNote("C", 1, "single", "cloud") +
            "<backup><duration>3</duration></backup>" + lyricNote("D", 2).repeat(3);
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

    const types: { [duration: number]: string } = { 1: "16th", 2: "eighth", 4: "quarter", 8: "half" };
    /** A note, with 4 divisions to a quarter. */
    const note: (duration: number, text?: string) => string = (duration, text) =>
        `<note><pitch><step>C</step><octave>5</octave></pitch><duration>${duration}</duration><voice>1</voice><type>${types[duration]}</type>
        ${text ? `<lyric><syllabic>single</syllabic><text>${text}</text></lyric>` : ""}</note>`;
    const chord: (text: string) => string = text => `<harmony><root><root-step>C</root-step></root><kind text="${text}">other</kind></harmony>`;
    const rest: (duration: number) => string = duration =>
        `<note><rest measure="yes"/><duration>${duration}</duration><voice>1</voice></note>`;

    /** Renders parts (lists of measures) in one system without stretching it, and returns the width of each measure's notes. */
    async function renderParts(parts: string[][], beats: number = 4, pickup: boolean = false): Promise<number[]> {
        osmd.setOptions({ renderSingleHorizontalStaffline: true });
        const attributes: string = `<attributes><divisions>4</divisions><time><beats>${beats}</beats><beat-type>4</beat-type></time></attributes>`;
        await osmd.load(`<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">
            <part-list>${parts.map((_, i) => `<score-part id="P${i}"><part-name>Part</part-name></score-part>`).join("")}</part-list>
            ${parts.map((measures, i) => `<part id="P${i}">${measures.map((notes, m) =>
                `<measure number="${m + 1}"${pickup && m === 0 ? ' implicit="yes"' : ""}>${m === 0 ? attributes : ""}${notes}</measure>`).join("")}
            </part>`).join("")}</score-partwise>`);
        osmd.render();
        return osmd.GraphicSheet.MeasureList.map(([measure]) => measure.minimumStaffEntriesWidth);
    }

    /** The space between each two neighboring lyrics or chord symbols of a staff, also across barlines. Negative if they overlap. */
    function labelGaps(staff: number): number[] {
        const boxes: BoundingBox[] = osmd.GraphicSheet.MeasureList.flatMap(measures => measures[staff].staffEntries).flatMap(entry =>
            [...entry.LyricsEntries, ...entry.graphicalChordContainers].map(label => label.GraphicalLabel.PositionAndShape));
        return boxes.slice(1).map((box, i) => box.AbsolutePosition.x + box.BorderLeft - boxes[i].AbsolutePosition.x - boxes[i].BorderRight);
    }

    /** A last 16th with a label, next to 16ths that make the notes wider than the minimum width the calculation starts from. */
    const shortLastNote: (label: string) => string[][] = label => [
        [note(4).repeat(4), note(8) + note(4) + note(2) + note(1) + label, note(4, "on") + note(4).repeat(3)],
        [note(4).repeat(4), note(1).repeat(16), note(4).repeat(4)]];

    it("doesn't stretch a measure for a long word on a short last note", async () => {
        const plain: number = (await renderParts(shortLastNote(note(1))))[1];
        const withWord: number = (await renderParts(shortLastNote(note(1, "strength"))))[1];
        expect(withWord).to.be.greaterThan(plain);
        expect(withWord).to.be.lessThan(plain * 1.18);
        expect(Math.min(...labelGaps(0))).to.be.greaterThan(0);
        osmd.render();
        expect(osmd.GraphicSheet.MeasureList[1][0].minimumStaffEntriesWidth).to.be.closeTo(withWord, 0.01);
    });

    it("doesn't stretch a measure for a long chord symbol on a short last note", async () => {
        const plain: number = (await renderParts(shortLastNote(note(1))))[1];
        const withChord: number = (await renderParts(shortLastNote(chord("maj7sus4") + note(1))))[1];
        expect(withChord).to.be.greaterThan(plain);
        expect(withChord).to.be.lessThan(plain * 2);
    });

    it("doesn't stretch a pickup measure for a long word on its short last note", async () => {
        const parts: (word?: string) => string[][] = word =>
            [[note(2) + note(1) + note(1, word), note(4, "on") + note(4).repeat(3)], [note(1).repeat(4), note(4).repeat(4)]];
        const plain: number = (await renderParts(parts(), 4, true))[0];
        const withWord: number = (await renderParts(parts("strength"), 4, true))[0];
        expect(withWord).to.be.lessThan(plain * 1.8);
        expect(Math.min(...labelGaps(0))).to.be.greaterThan(0);
    });

    // VexFlow shares out the width by the first voice's time, here of a whole rest, which is longer than the measure
    it("gives words the room they need below a whole measure rest in 3/4", async () => {
        const words: string = note(1).repeat(4) + note(1, "strength") + note(1, "through") + note(1).repeat(5) + note(1, "strengthening");
        const [plain, withWords]: number[] = await renderParts([[rest(12), rest(12)], [note(1).repeat(12), words]], 3);
        expect(Math.min(...labelGaps(1))).to.be.greaterThan(0);
        expect(withWords).to.be.lessThan(plain * 1.85);
    });

    // a wider measure doesn't move its first note, so it makes no room there
    it("doesn't stretch a measure for the previous one's last word if its own first word is on the first note", async () => {
        const [, withWord, plain]: number[] = await renderParts(
            [[note(1, "strength"), note(4, "on") + note(4).repeat(3), note(4).repeat(4)]], 4, true);
        expect(withWord).to.be.closeTo(plain, 0.01);
    });

    // a long word starts further left of its note than a short one
    it("keeps a long word clear of the short word before it", async () => {
        const words: string = note(1).repeat(3) + ["o", "wandering", "strength", "o", "o", "a"].map(word => note(1, word)).join("") + note(1).repeat(7);
        const width: number = (await renderParts([[note(4).repeat(4), words], [note(4).repeat(4), note(1).repeat(16)]]))[1];
        expect(Math.min(...labelGaps(0))).to.be.greaterThan(0);
        expect(width).to.be.lessThan(45);
    });

    // the measures that the second part of #2041 made too wide, with the spacing from there
    it.each([
        ["test_lyrics_unused_space_issue1272.musicxml", 3, 20],
        ["test_lyrics_number_string.musicxml", 1, 20],
        ["OSMD_function_test_auto-custom-coloring-entchen.musicxml", 3, 28],
    ])("doesn't stretch a measure for a lyric just before its end: %s", async (file, measureNumber, maxWidth) => {
        osmd.EngravingRules.HorizontalBetweenLyricsDistance = 0.25;
        osmd.EngravingRules.VoiceSpacingMultiplierVexflow = 0.62;
        osmd.EngravingRules.VoiceSpacingAddendVexflow = 3;
        await osmd.load(TestUtils.getScore(file));
        osmd.render();
        const measure: GraphicalMeasure = osmd.GraphicSheet.MeasureList[measureNumber - 1][0];
        expect(measure.minimumStaffEntriesWidth).to.be.lessThan(maxWidth);
    });
});
